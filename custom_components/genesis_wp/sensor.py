import logging
import re
from functools import lru_cache
from numbers import Number

from genesis_wp.derived import HC2_PUMP, HC2_SUPPLY
from genesis_wp.const import KEY_ENUM
from genesis_wp.const import KEY_KIND
from genesis_wp.const import KEY_UNIT
from genesis_wp.const import REG_INPUT
from genesis_wp.const import KEY_REG_TYPE
from genesis_wp.const import REG_HOLDING
from genesis_wp.const import REGISTERS
from homeassistant.components.sensor import RestoreSensor
from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.components.sensor import SensorEntity
from homeassistant.components.sensor import SensorEntityDescription
from homeassistant.components.sensor import SensorStateClass
from homeassistant.const import EntityCategory, UnitOfEnergy, UnitOfPower
from homeassistant.const import UnitOfTemperature
from homeassistant.const import UnitOfTime
from homeassistant.const import UnitOfVolumeFlowRate
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.util.unit_conversion import PowerConverter
from homeassistant.helpers.restore_state import RestoredExtraData
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import COMPRESSOR_SIGNAL, POWER_OUTPUT
from genesis_wp.buffer_use import curve_gap
from genesis_wp.cycles import HOT_WATER, mean_band, run_band
from genesis_wp import ground_loop
from genesis_wp.power_meter import metered_power
from genesis_wp.provenance import INPUT_UNAVAILABLE, integral_origin, value_origin

from .fr2 import fr2_diagram
from .register_entity import ANCHOR_ATTRIBUTES, ProvenanceAnchor, RegisterAnchor

from .const import CORE_SETTINGS
from .const import CURVE_X
from .const import DOMAIN
from .const import HEATPUMP_ALARMS
from .const import HEATPUMP_ATTRIBUTES
from .const import HEATING_CURVES
from .const import HEATPUMP_SENSOR
from .const import OUTDOOR_TEMPERATURE
from .const import POWER_METER, POWER_METER_SUBTRACT
from .const import REGISTER_EXCLUSIONS
from .const import REGISTER_OVERRIDES
from .const import SETTING_DEPENDENCIES

_LOGGER = logging.getLogger(__name__)

# DHF-REQ: genesis-wp-ha/requirement-17
KIND_CLASSES = {
    "temperature": SensorDeviceClass.TEMPERATURE,
    "temperature_delta": None,
    "pressure": SensorDeviceClass.PRESSURE,
    "power": SensorDeviceClass.POWER,
    "energy": SensorDeviceClass.ENERGY,
    "current": SensorDeviceClass.CURRENT,
    "voltage": SensorDeviceClass.VOLTAGE,
    "duration": SensorDeviceClass.DURATION,
    "percent": None,
    "speed": None,
    "count": None,
    "dimensionless": None,
    "state": None,
}


@lru_cache(maxsize=None)
def _warn_unknown_kind(register, value_kind):
    """Warn once per register/kind pair, including across entry reloads."""
    _LOGGER.warning("Register %s has unknown value kind %r; using a plain sensor", register, value_kind)


async def async_setup_entry(hass, config_entry, async_add_entities):
    """Add the heat pump's sensors from a config_entry, except those of absent modules (requirement-12)."""
    coordinator = hass.data[DOMAIN][config_entry.entry_id]

    sensors = [
        ThermiaHeatpumpSensor(coordinator, HEATPUMP_SENSOR),
        DisabledEntitiesSensor(coordinator),
        HC2RoomSetPointSensor(coordinator),
    ]
    for register, spec in REGISTERS.items():
        if not spec[coordinator.kind] or register in coordinator.excluded or register in REGISTER_EXCLUSIONS:
            continue
        if coordinator.kind in spec.get(KEY_ENUM, {}):
            sensors.append(EnumRegisterSensor(coordinator, register))
        elif spec[KEY_REG_TYPE] == REG_INPUT:
            sensors.append(ThermiaGenericSensor(coordinator, register))
        elif spec[KEY_REG_TYPE] == REG_HOLDING:
            sensors.append(ThermiaSettingSensor(coordinator, register))
    sensors.extend(FlowSensor(coordinator, key) for key in coordinator.flow_estimators)
    if coordinator.supports_hc2_return:
        sensors.extend((HC2ReturnSensor(coordinator), RoomHeatSensor(coordinator)))
        if coordinator.fr2_setting is not None and not coordinator.hc2_modules_absent:
            sensors.append(HC2FlowSensor(coordinator))
    if coordinator.rooms_heat is not None:
        sensors.append(
            DailyHeatSensor(coordinator, "heat_to_rooms_today", coordinator.rooms_heat, "hc2_heat", report_coverage=True)
        )
    if coordinator.produced_heat is not None:
        sensors.append(DailyHeatSensor(coordinator, "heat_produced_today", coordinator.produced_heat, POWER_OUTPUT))
    if coordinator.run_tracker is not None:
        sensors.extend(CompressorRunSensor(coordinator, key) for key in COMPRESSOR_STATISTICS)
    if coordinator.buffer_use is not None:
        sensors.extend((
            LastDischargeSensor(coordinator),
            DailyDischargeSensor(coordinator),
            BufferJudgementSensor(coordinator),
        ))
    if coordinator.supports_curve_gap:
        sensors.append(CurveGapSensor(coordinator))
    sensors.extend(
        GroundLoopSensor(coordinator, description, function)
        for description, function, inputs in GROUND_LOOP
        if all(REGISTERS[key][coordinator.kind] and key not in coordinator.excluded for key in inputs)
    )
    if meter := config_entry.options.get(POWER_METER):
        sensors.append(MeteredPowerSensor(coordinator, meter, config_entry.options.get(POWER_METER_SUBTRACT)))
    async_add_entities(sensors, False)
    coordinator.setup_entity_ids["sensor"] = {sensor.unique_id for sensor in sensors}


# DHF-REQ: genesis-wp-ha/requirement-35
class DisabledEntitiesSensor(SensorEntity):
    """Count disabled entities from this config entry for the drawing notice."""

    _attr_should_poll = False
    _attr_has_entity_name = True
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_translation_key = "disabled_entities"
    _attr_icon = "mdi:counter"
    _attr_extra_state_attributes = {"genesis_wp_diagnostic": "disabled_entities"}

    def __init__(self, coordinator):
        self._entry_id = coordinator.entry_id
        self._attr_unique_id = f"{self._entry_id}_disabled_entities"
        self._attr_device_info = coordinator.device_info

    async def async_added_to_hass(self):
        registry = er.async_get(self.hass)

        def is_counted(entity):
            return (
                entity is not None
                and entity.config_entry_id == self._entry_id
                and entity.disabled_by is not None
                and entity.unique_id != self.unique_id
            )

        disabled_ids = {
            entity.entity_id
            for entity in er.async_entries_for_config_entry(registry, self._entry_id)
            if is_counted(entity)
        }
        self._attr_native_value = len(disabled_ids)

        @callback
        def registry_updated(event):
            entity_id = event.data["entity_id"]
            disabled_ids.discard(event.data.get("old_entity_id", entity_id))
            if is_counted(registry.async_get(entity_id)):
                disabled_ids.add(entity_id)
            count = len(disabled_ids)
            if count != self._attr_native_value:
                self._attr_native_value = count
                self.async_write_ha_state()

        self.async_on_remove(
            self.hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, registry_updated)
        )


class RegisterSensor(RegisterAnchor, SensorEntity):
    """A sensor fed by registers of the coordinator's last update."""

    _attr_should_poll = False
    _attr_has_entity_name = True

    def __init__(self, coordinator, kind):
        """Initialize."""
        self.coordinator = coordinator
        self.kind = kind
        # DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-215
        self._attr_translation_key = kind
        self._attr_unique_id = coordinator.unique_id(kind)
        self._attr_device_info = coordinator.device_info_for(kind)
        self._attr_entity_category = coordinator.entity_category_for(kind)
        if kind in REGISTERS:
            spec = REGISTERS[kind]
            # DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-216
            if coordinator.kind in spec.get(KEY_ENUM, {}):
                self._attr_device_class = SensorDeviceClass.ENUM
                self._attr_state_class = None
                self._attr_native_unit_of_measurement = None
                self._attr_options = list(spec[KEY_ENUM][coordinator.kind].values())
                return
            override = REGISTER_OVERRIDES.get(kind, {})
            self._value_kind = override.get("kind", spec.get(KEY_KIND, {}).get(coordinator.kind))
            self._attr_native_unit_of_measurement = override.get("unit", spec.get(KEY_UNIT, {}).get(coordinator.kind))
            self._attr_device_class = KIND_CLASSES.get(self._value_kind)
            self._attr_state_class = (
                SensorStateClass.TOTAL_INCREASING if self._value_kind == "energy"
                else None if self._value_kind == "state"
                else SensorStateClass.MEASUREMENT
            )
            if self._value_kind not in KIND_CLASSES:
                _warn_unknown_kind(kind, self._value_kind)

    def _subscribed(self):
        return [self.kind]

    @property
    def state_class(self):
        """Unknown kinds support statistics only while their value is numeric."""
        if getattr(self, "_value_kind", "state") not in KIND_CLASSES:
            value = self.coordinator.data.get(self.kind)
            return SensorStateClass.MEASUREMENT if isinstance(value, Number) and not isinstance(value, bool) else None
        return self._attr_state_class

    @property
    def icon(self):
        """Leave the icon to Home Assistant when a device class names the quantity; else the fallback."""
        if self.device_class is not None:
            return None
        return super().icon

    @property
    def suggested_object_id(self):
        """Spell a negative number as minus: slugify would drop the sign of '-5 °C'."""
        name = super().suggested_object_id
        return re.sub(r"-(?=\d)", "minus ", name) if isinstance(name, str) else name

    @property
    def available(self):
        """Unavailable when the update failed, or this register is not fitted or was not read."""
        return self.coordinator.last_update_success and self.coordinator.has_value(self.kind)

    async def async_added_to_hass(self):
        """Subscribe the registers and follow coordinator updates."""
        await super().async_added_to_hass()
        self.coordinator.registerAttribute(self._subscribed())
        self.async_on_remove(
            self.coordinator.async_add_listener(self.async_write_ha_state)
        )

    async def async_update(self):
        """Update the heat pump entity."""
        await self.coordinator.async_request_refresh()


class ThermiaHeatpumpSensor(RegisterSensor):
    """The heat pump's operating state, with the main readings as attributes."""

    _attr_entity_registry_enabled_default = True

    def __init__(self, coordinator, kind):
        """Initialize."""
        super().__init__(coordinator, kind)
        # DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-215
        self._attr_translation_key = "heatpump"
        self._attr_unique_id = f"{coordinator.entry_id}_heatpump"
        self._attr_device_info = coordinator.device_info
        self._attr_entity_category = None

    def _subscribed(self):
        return [self.kind, *(attr[0] for attr in HEATPUMP_ATTRIBUTES), *HEATPUMP_ALARMS]

    @property
    def native_value(self):
        """Return the state."""
        return self.coordinator.register_value(self.kind)

    @property
    def extra_state_attributes(self):
        """Return the main readings."""
        attrs = {}
        for attr in HEATPUMP_ATTRIBUTES:
            label = (attr[0].split("_", 1)[-1]).title()
            val = self.coordinator.register_value(attr[0])
            if attr[1] and val is not None:
                val = f"{val} {attr[1]}"
            attrs[label] = val
        if self.has_alarm():
            attrs["Active alarms"] = ""
        return attrs

    @property
    def icon(self):
        """Return the icon."""
        if self.device_class is not None:
            return None
        if self.has_alarm():
            return "mdi:alert"
        return "mdi:pulse"

    def has_alarm(self):
        return any(self.coordinator.data.get(alarm) for alarm in HEATPUMP_ALARMS)


# DHF-REQ: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-198
# DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-216
class EnumRegisterSensor(RegisterSensor):
    """Publish a translated enum key and keep the controller code for diagnostics."""

    @property
    def native_value(self):
        return self.coordinator.register_value(self.kind)

    @property
    def extra_state_attributes(self):
        mode = self.coordinator.labels.get(self.kind)
        return {"raw": mode.raw} if mode is not None else None


class ThermiaGenericSensor(RegisterSensor):
    """One register as a sensor."""

    def __init__(self, coordinator, kind):
        """Initialize."""
        super().__init__(coordinator, kind)
        self._attr_icon = "mdi:gauge"
        if kind in CORE_SETTINGS:
            self._attr_entity_registry_enabled_default = True

    def _subscribed(self):
        curve = HEATING_CURVES.get(self.kind)
        if curve is None:
            return [self.kind]
        return [self.kind, OUTDOOR_TEMPERATURE, *CURVE_X, *curve]

    @property
    def native_value(self):
        """Return the state."""
        return self.coordinator.data.get(self.kind)

    @property
    def extra_state_attributes(self):
        """A set temperature carries its circuit's heating curve and the outdoor temperature for the card."""
        curve = HEATING_CURVES.get(self.kind)
        if curve is None:
            return None
        coordinator = self.coordinator
        if coordinator.data is None:
            return None
        return {
            "curve": [
                [coordinator.data[x], coordinator.data[y]]
                for x, y in zip(CURVE_X, curve)
                if coordinator.has_value(x) and coordinator.has_value(y)
            ],
            "outdoor_temperature": (
                coordinator.data[OUTDOOR_TEMPERATURE] if coordinator.has_value(OUTDOOR_TEMPERATURE) else None
            ),
        }


class ThermiaSettingSensor(RegisterSensor):
    """One holding register, a heat pump setting, shown read-only."""

    _attr_icon = "mdi:tune"

    def __init__(self, coordinator, kind):
        """Initialize."""
        super().__init__(coordinator, kind)
        if kind in CORE_SETTINGS:
            self._attr_entity_registry_enabled_default = True

    def _subscribed(self):
        return [self.kind, *SETTING_DEPENDENCIES.get(self.kind, ())]

    @property
    def native_value(self):
        """Return the state."""
        return self.coordinator.data.get(self.kind)


# DHF-REQ: genesis-wp-ha/requirement-26
class FlowSensor(ProvenanceAnchor, SensorEntity):
    """A loop's estimated flow from the library's FlowEstimator held by the coordinator.

    Unknown while the estimator has no value (no calculated window and no calibration yet),
    never 0. The frontend anchor is ``derived_<key>``, alongside the register entities.
    """

    _attr_should_poll = False
    _attr_has_entity_name = True
    _attr_device_class = SensorDeviceClass.VOLUME_FLOW_RATE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfVolumeFlowRate.LITERS_PER_MINUTE
    _attr_suggested_display_precision = 1
    _attr_entity_registry_enabled_default = True
    _unrecorded_attributes = ANCHOR_ATTRIBUTES | {"calibration"}

    def __init__(self, coordinator, key):
        """Initialize; the sensor sits on the heat pump's internal device with the loop's pump."""
        self.coordinator = coordinator
        self.key = key
        # DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-215
        self._attr_translation_key = f"derived_{key}"
        self._attr_unique_id = f"{coordinator.entry_id}_derived_{key}"
        loop = coordinator.flow_estimators[key].loop
        self._attr_device_info = coordinator.device_info_for(loop.pump)

    def _anchor(self):
        return {"register": f"derived_{self.key}"}

    def _origin(self):
        return value_origin(self.coordinator.kind, self.key)

    def _reason_code(self):
        estimate = self.coordinator.flows.get(self.key)
        return None if estimate is None else estimate.reason_code

    @property
    def available(self):
        """Unavailable only when the last update failed; no estimate yet is unknown, not unavailable."""
        return self.coordinator.last_update_success

    @property
    def native_value(self):
        """The estimated flow [L/min], or None."""
        estimate = self.coordinator.flows.get(self.key)
        return None if estimate is None else estimate.value

    @property
    def extra_state_attributes(self):
        """How the value was obtained and the learned calibration [L/min per %]."""
        estimate = self.coordinator.flows.get(self.key)
        if estimate is None:
            return {"source": "unknown", "calibration": None}
        return {"source": estimate.source, "calibration": estimate.calibration}

    async def async_added_to_hass(self):
        """Follow coordinator updates."""
        await super().async_added_to_hass()
        self.async_on_remove(self.coordinator.async_add_listener(self.async_write_ha_state))


# DHF-REQ: genesis-wp-ha/requirement-36
class HC2RoomSetPointSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """The calibrated estimate stays unknown until the library has a value."""

    _attr_has_entity_name = True
    _attr_translation_key = "derived_hc2_room_set_point"
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_suggested_display_precision = 1

    def __init__(self, coordinator):
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry_id}_{self._attr_translation_key}"
        self._attr_device_info = coordinator.device_info_for(HC2_SUPPLY)

    def _anchor(self):
        return {"register": self._attr_translation_key}

    def _origin(self):
        return value_origin(self.coordinator.kind, "hc2_room_set_point")

    def _reason_code(self):
        return self.coordinator.room_set_point.reason_code

    @property
    def native_value(self):
        return self.coordinator.room_set_point.value

    @property
    def extra_state_attributes(self):
        estimate = self.coordinator.room_set_point
        return {
            "low": estimate.low,
            "high": estimate.high,
            "resolution": estimate.resolution,
            "reason": estimate.reason,
        }


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-278
class HC2FlowSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """The heating circuit 2 flow for the FR2 setting and the open valves; 0 while FR2 is off."""

    _attr_has_entity_name = True
    _attr_translation_key = "derived_hc2_flow"
    _attr_device_class = SensorDeviceClass.VOLUME_FLOW_RATE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfVolumeFlowRate.LITERS_PER_MINUTE
    _attr_suggested_display_precision = 1
    _unrecorded_attributes = ANCHOR_ATTRIBUTES | {"pump_curve", "circuit_curve", "readings"}

    def __init__(self, coordinator):
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry_id}_{self._attr_translation_key}"
        self._attr_device_info = coordinator.device_info_for(coordinator.flow_estimators["condenser_flow"].loop.pump)

    def _anchor(self):
        return {"register": self._attr_translation_key}

    # DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
    @property
    def extra_state_attributes(self):
        """The points of the FR2 diagram on the Circuit 2 tab."""
        coordinator = self.coordinator
        count = coordinator.open_valves if coordinator.fr2_valves else coordinator.valves
        return {"open_valves": coordinator.open_valves, "valves": coordinator.valves,
                **fr2_diagram(coordinator.fr2_setting, count, coordinator.valves)}

    def _origin(self):
        return value_origin(self.coordinator.kind, "hc2_circuit_flow")

    def _pump_on(self):
        coordinator = self.coordinator
        return None if HC2_PUMP in coordinator.thermia.unread else coordinator.data.get(HC2_PUMP)

    def _reason_code(self):
        on = self._pump_on()
        if on is None:
            return INPUT_UNAVAILABLE
        return self.coordinator.circuit_flow_reason if on else None

    @property
    def native_value(self):
        on = self._pump_on()
        return None if on is None else self.coordinator.circuit_flow if on else 0


# DHF-REQ: genesis-wp-ha/requirement-27 genesis-wp-ha/ac-118
class HC2ReturnSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """The estimated heating circuit 2 return temperature."""

    _attr_has_entity_name = True
    # DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-215
    _attr_translation_key = "derived_hc2_return"
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_suggested_display_precision = 1
    _flow_attributes = (
        "hot_port_flow", "bypass_flow", "buffer_return_flow",
        "heat_pump_return_flow", "either_way_flow",
    )
    _unrecorded_attributes = ANCHOR_ATTRIBUTES.union(_flow_attributes)

    def __init__(self, coordinator):
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry_id}_derived_hc2_return"
        self._attr_device_info = coordinator.device_info_for(coordinator.flow_estimators["condenser_flow"].loop.pump)

    # DHF-REQ: genesis-wp-ha/requirement-27 genesis-wp-ha/ac-119
    def _anchor(self):
        """Expose the configured flow even while the return estimate is unavailable."""
        return {"register": "derived_hc2_return", "circuit_flow": self.coordinator.circuit_flow,
                "open_valves": self.coordinator.open_valves, "valves": self.coordinator.valves}

    def _origin(self):
        return value_origin(self.coordinator.kind, "hc2_return_temperature")

    def _reason_code(self):
        return self.coordinator.hc2_reason_code("hc2_return_temperature")

    @property
    def available(self):
        return super().available and self.native_value is not None

    @property
    def native_value(self):
        return self.coordinator.hc2_return.value

    # DHF-REQ: genesis-wp-ha/requirement-27 genesis-wp-ha/ac-194 genesis-wp-ha/ac-195
    @property
    def extra_state_attributes(self):
        estimate = self.coordinator.hc2_return
        attributes = {"source": "estimate", "heat": estimate.heat}
        for key in self._flow_attributes:
            flow = getattr(estimate, key)
            rounded = round(flow, 2) if flow is not None else None
            # Preserve the direction and activity of flows below display precision.
            attributes[key] = flow if rounded == 0 else rounded
        return attributes


class HeatSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """A heat balance measurement on the internal heat pump device."""

    _attr_has_entity_name = True
    _attr_suggested_display_precision = 2

    def __init__(self, coordinator, key):
        super().__init__(coordinator)
        self._attr_translation_key = f"derived_{key}"
        self._attr_unique_id = f"{coordinator.entry_id}_{self._attr_translation_key}"
        self._attr_device_info = coordinator.device_info_for(COMPRESSOR_SIGNAL)

    def _anchor(self):
        return {"register": self._attr_translation_key}


# DHF-REQ: genesis-wp-ha/requirement-29 genesis-wp-ha/ac-137
class RoomHeatSensor(HeatSensor):
    """Instantaneous heating circuit 2 heat from the library estimator."""

    _attr_device_class = SensorDeviceClass.POWER
    _attr_native_unit_of_measurement = UnitOfPower.KILO_WATT
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coordinator):
        super().__init__(coordinator, "heat_to_rooms")

    def _origin(self):
        return value_origin(self.coordinator.kind, "hc2_heat")

    def _reason_code(self):
        return self.coordinator.hc2_reason_code("hc2_heat")

    @property
    def native_value(self):
        return self.coordinator.hc2_return.heat

    @property
    def available(self):
        return super().available and self.native_value is not None


# DHF-REQ: genesis-wp-ha/requirement-41 genesis-wp-ha/ac-264
GROUND_LOOP = (
    (
        SensorEntityDescription(
            key="brine_temperature_difference",
            translation_key="derived_brine_temperature_difference",
            device_class=SensorDeviceClass.TEMPERATURE_DELTA,
            native_unit_of_measurement=UnitOfTemperature.KELVIN,
            state_class=SensorStateClass.MEASUREMENT,
            suggested_display_precision=1,
        ),
        ground_loop.brine_temperature_difference,
        (ground_loop.BRINE_PUMP, ground_loop.BRINE_IN, ground_loop.BRINE_OUT),
    ),
    (
        SensorEntityDescription(
            key="ground_heat",
            translation_key="derived_ground_heat",
            device_class=SensorDeviceClass.POWER,
            native_unit_of_measurement=UnitOfPower.KILO_WATT,
            state_class=SensorStateClass.MEASUREMENT,
            suggested_display_precision=2,
        ),
        ground_loop.ground_heat,
        (ground_loop.COMPRESSOR, ground_loop.HEAT_OUTPUT, ground_loop.CONSUMED_POWER),
    ),
)


class GroundLoopSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """A ground loop value the library derives from one update."""

    _attr_has_entity_name = True

    def __init__(self, coordinator, description, function):
        super().__init__(coordinator)
        self.entity_description = description
        self._function = function
        self._attr_unique_id = f"{coordinator.entry_id}_{description.translation_key}"
        self._attr_device_info = coordinator.device_info_for(COMPRESSOR_SIGNAL)

    @property
    def _result(self):
        return self._function(self.coordinator.data, self.coordinator.thermia.unread)

    def _anchor(self):
        return {"register": self.entity_description.translation_key}

    def _origin(self):
        return value_origin(self.coordinator.kind, self.entity_description.key)

    def _reason_code(self):
        return self._result.reason_code

    @property
    def native_value(self):
        return self._result.value


# DHF-REQ: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-269
class MeteredPowerSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """Electricity of the heat pump from an external meter, read together with each heat pump update."""

    _attr_has_entity_name = True
    _attr_translation_key = "derived_metered_power"
    _attr_device_class = SensorDeviceClass.POWER
    _attr_native_unit_of_measurement = UnitOfPower.KILO_WATT
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_suggested_display_precision = 2

    def __init__(self, coordinator, meter, subtract):
        super().__init__(coordinator)
        self._meter = meter
        self._subtract = subtract
        # Home Assistant reads the attributes while registering, before the meters can be read.
        self._result = metered_power(None)
        self._attr_unique_id = f"{coordinator.entry_id}_{self._attr_translation_key}"
        self._attr_device_info = coordinator.device_info_for(ground_loop.CONSUMED_POWER)

    async def async_added_to_hass(self):
        self._read()
        await super().async_added_to_hass()

    def _kilowatts(self, entity_id):
        """State of a power sensor in kW, or None when it has no usable value."""
        state = self.hass.states.get(entity_id) if entity_id else None
        unit = state.attributes.get("unit_of_measurement") if state else None
        try:
            return PowerConverter.convert(float(state.state), unit, UnitOfPower.KILO_WATT)
        except (AttributeError, ValueError, HomeAssistantError):
            return None

    def _read(self):
        self._result = metered_power(
            self._kilowatts(self._meter), self._kilowatts(self._subtract), subtracting=self._subtract is not None
        )

    @callback
    def _handle_coordinator_update(self):
        self._read()
        super()._handle_coordinator_update()

    def _anchor(self):
        return {"register": self._attr_translation_key}

    def _origin(self):
        return value_origin(self.coordinator.kind, "metered_power")

    def _reason_code(self):
        return self._result.reason_code

    @property
    def native_value(self):
        return self._result.value


# DHF-REQ: genesis-wp-ha/requirement-29 genesis-wp-ha/ac-140
class DailyHeatSensor(HeatSensor, RestoreSensor):
    """A restorable local-day energy counter."""

    _attr_device_class = SensorDeviceClass.ENERGY
    _attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR
    _attr_state_class = SensorStateClass.TOTAL_INCREASING

    def __init__(self, coordinator, key, tracker, power, *, report_coverage=False):
        """Integrate ``power``, the library key of a register or derived value."""
        super().__init__(coordinator, key)
        self._power = power
        self._tracker = tracker
        self._report_coverage = report_coverage
        self._publish_zero = False

    def _origin(self):
        return integral_origin(value_origin(self.coordinator.kind, self._power))

    async def async_added_to_hass(self):
        if (restored := await self.async_get_last_extra_data()) is not None:
            self._tracker.restore(restored.as_dict())
        await super().async_added_to_hass()

    @property
    def extra_restore_state_data(self):
        return RestoredExtraData(self._tracker.snapshot())

    @property
    def native_value(self):
        if self._publish_zero:
            return 0.0
        return self._tracker.energy

    # DHF-REQ: genesis-wp-ha/requirement-29 genesis-wp-ha/ac-178
    @property
    def available(self):
        if self._report_coverage and not self.coordinator.rooms_heat_estimable:
            return False
        return super().available

    # DHF-REQ: genesis-wp-ha/requirement-29 genesis-wp-ha/ac-177
    @callback
    def _handle_coordinator_update(self):
        """Publish 0 before the first new-day value, so statistics see the meter reset.

        total_increasing detects a reset only from a drop; a new-day value above the old
        day's final one would otherwise be recorded as the difference only.
        """
        if self._tracker.take_rollover():
            self._publish_zero = True
            self.async_write_ha_state()
            self._publish_zero = False
        super()._handle_coordinator_update()

    @property
    def extra_state_attributes(self):
        if self._report_coverage:
            return {"coverage": self._tracker.coverage}
        return None


COMPRESSOR_STATISTICS = {
    "starts_today": None,
    "hot_water_starts_today": None,
    "short_heating_runs_today": None,
    "running_hours_today": UnitOfTime.HOURS,
    "heating_run_minimum": UnitOfTime.MINUTES,
    "heating_run_mean": UnitOfTime.MINUTES,
    "heating_run_maximum": UnitOfTime.MINUTES,
    "last_run_length": UnitOfTime.MINUTES,
}


# DHF-REQ: genesis-wp-ha/requirement-28
class CompressorRunSensor(ProvenanceAnchor, CoordinatorEntity, SensorEntity):
    """A read-only statistic backed by the entry's shared daily compressor runs."""

    _attr_has_entity_name = True

    def __init__(self, coordinator, key):
        super().__init__(coordinator)
        self._key = key
        self._register = f"derived_{key}"
        self._tracker = coordinator.run_tracker
        self._attr_translation_key = self._register
        self._attr_unique_id = f"{coordinator.entry_id}_{self._register}"
        self._attr_device_info = coordinator.device_info_for(COMPRESSOR_SIGNAL)
        self._attr_native_unit_of_measurement = COMPRESSOR_STATISTICS[key]
        if self._attr_native_unit_of_measurement is None:
            self._attr_icon = "mdi:counter"
        else:
            self._attr_device_class = SensorDeviceClass.DURATION

    def _anchor(self):
        return {"register": self._register}

    def _origin(self):
        return value_origin(self.coordinator.kind, self._key)

    def _reason_code(self):
        return self._tracker.reason_codes.get(self._key)

    @property
    def native_value(self):
        value = self._tracker.values.get(self._key)
        if value is None or self._attr_native_unit_of_measurement is None:
            return value
        return round(value, 2 if self._key == "running_hours_today" else 1)

    @property
    def extra_state_attributes(self):
        value = self._tracker.values.get(self._key)
        if value is None or self._attr_native_unit_of_measurement != UnitOfTime.MINUTES:
            return None
        if self._key == "heating_run_mean":
            return {"band": mean_band(value)}
        if self._key != "last_run_length":
            return {"band": run_band(value)}
        kind = self._tracker.daily.runs[-1][0]
        # The run-length scale judges heating runs only; a hot-water run has none (design_decision-2, ac-163).
        return {"kind": kind} if kind == HOT_WATER else {"band": run_band(value), "kind": kind}


# DHF-REQ: genesis-wp-ha/requirement-30
class BufferUseSensor(HeatSensor):
    """A buffer assessment reading; unavailable once the buffer tank or circuit 2 is absent."""

    _library_key: str

    def _origin(self):
        return value_origin(self.coordinator.kind, self._library_key)

    def _reason_code(self):
        # An evaluator reason would mislead once the modules it judges are absent.
        if self.coordinator.hc2_modules_absent:
            return None
        return self.coordinator.buffer_use.reason_codes.get(self._library_key)

    @property
    def available(self):
        return super().available and not self.coordinator.hc2_modules_absent


class BufferDeltaSensor(BufferUseSensor):
    """A temperature difference in kelvins."""

    _attr_icon = "mdi:thermometer-lines"
    _attr_native_unit_of_measurement = "K"
    _attr_state_class = SensorStateClass.MEASUREMENT


class LastDischargeSensor(BufferDeltaSensor):
    """The last completed and eligible buffer discharge phase."""

    _library_key = "last_restart_margin"

    def __init__(self, coordinator):
        super().__init__(coordinator, "last_discharge_restart_margin")

    @property
    def native_value(self):
        phase = self.coordinator.buffer_use.last
        return phase.margin if phase is not None else None

    @property
    def extra_state_attributes(self):
        phase = self.coordinator.buffer_use.last
        if phase is None:
            return None
        return {
            "drawn_energy": round(phase.energy, 2) if phase.energy is not None else None,
            "cold_tail_share": round(phase.share, 1),
        }


class DailyDischargeSensor(BufferDeltaSensor):
    """The median of the buffer discharges completed today."""

    _library_key = "median_restart_margin_today"

    def __init__(self, coordinator):
        super().__init__(coordinator, "median_restart_margin_today")
        self._evaluator = coordinator.buffer_use

    @property
    def native_value(self):
        return self._evaluator.daily[0]

    @property
    def extra_state_attributes(self):
        _, share = self._evaluator.daily
        return {
            "median_cold_tail_share": round(share, 1) if share is not None else None,
            "phase_count": len(self._evaluator.phases),
        }


class BufferJudgementSensor(BufferUseSensor):
    """Whether the observed discharges suggest keeping, lowering or raising the reference."""

    _library_key = "buffer_judgement"

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["keep", "lower", "raise"]
    _attr_suggested_display_precision = None

    def __init__(self, coordinator):
        super().__init__(coordinator, "buffer_judgement")

    @property
    def native_value(self):
        return self.coordinator.buffer_use.judgement

    @property
    def extra_state_attributes(self):
        return {"reference_offset": self.coordinator.buffer_use.offset}


# DHF-REQ: genesis-wp-ha/requirement-30 genesis-wp-ha/ac-145
class CurveGapSensor(BufferDeltaSensor):
    """The live difference between the buffer and circuit 2 set points."""

    _library_key = "curve_gap"

    def __init__(self, coordinator):
        super().__init__(coordinator, "curve_gap")

    @property
    def _gap(self):
        return curve_gap(self.coordinator.data, self.coordinator.thermia.unread)

    def _reason_code(self):
        return None if self.coordinator.hc2_modules_absent else self._gap.reason_code

    @property
    def native_value(self):
        return self._gap.value

    @property
    def available(self):
        return super().available and self.native_value is not None
