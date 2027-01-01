"""External power meter: options and metered power input (requirement-43)."""
import pytest
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from custom_components.genesis_wp.const import DOMAIN, POWER_METER, POWER_METER_SUBTRACT

from .harness import PROFILE_615
from .test_options import setup_with_options

METER, BOILER = "sensor.meter_total", "sensor.boiler"
POWER = {"device_class": "power"}


def set_meters(hass, meter, boiler):
    hass.states.async_set(METER, meter, {**POWER, "unit_of_measurement": "W"})
    hass.states.async_set(BOILER, boiler, {**POWER, "unit_of_measurement": "kW"})


def metered(hass, entry):
    entity_id = er.async_get(hass).async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_derived_metered_power")
    return entity_id and hass.states.get(entity_id)


# DHF-TEST: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-268
async def test_options_select_show_refuse_and_clear_the_meters(hass, start_emulator):
    entry = await setup_with_options(hass, await start_emulator(PROFILE_615), {})
    set_meters(hass, "500", "0.1")
    flow = hass.config_entries.options

    async def submit(**meters):
        form = await flow.async_init(entry.entry_id)
        schema = form["data_schema"].schema
        defaults = {str(key): key.default() for key in schema if callable(key.default)}
        return form, await flow.async_configure(form["flow_id"], {**defaults, **meters})

    form, refused = await submit(**{POWER_METER_SUBTRACT: BOILER})
    selectors = {str(key): value for key, value in form["data_schema"].schema.items()}
    own = er.async_get(hass).async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_input_current_consumed_power")
    for key in (POWER_METER, POWER_METER_SUBTRACT):
        config = selectors[key].config
        assert config["domain"] == ["sensor"] and config["device_class"] == ["power"]
        assert not own or own in config["exclude_entities"]
        assert any(entity_id.startswith("sensor.") for entity_id in config["exclude_entities"])
    assert refused["errors"] == {POWER_METER_SUBTRACT: "subtract_without_meter"}
    _, refused = await submit(**{POWER_METER: METER, POWER_METER_SUBTRACT: METER})
    assert refused["errors"] == {POWER_METER_SUBTRACT: "same_power_meter"}

    _, saved = await submit(**{POWER_METER: METER, POWER_METER_SUBTRACT: BOILER})
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    form, _ = await submit()  # both fields cleared
    shown = {str(key): (key.description or {}).get("suggested_value") for key in form["data_schema"].schema}
    assert (shown[POWER_METER], shown[POWER_METER_SUBTRACT]) == (METER, BOILER)
    await hass.async_block_till_done()
    assert POWER_METER not in entry.options and POWER_METER_SUBTRACT not in entry.options
    assert metered(hass, entry) is None, "the sensor goes with the option"


# DHF-TEST: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-269
async def test_metered_power_follows_the_meters_with_each_update(hass, start_emulator):
    set_meters(hass, "579.4", "0.1")
    entry = await setup_with_options(
        hass, await start_emulator(PROFILE_615), {POWER_METER: METER, POWER_METER_SUBTRACT: BOILER}
    )
    coordinator = hass.data[DOMAIN][entry.entry_id]

    async def read(meter, boiler):
        set_meters(hass, meter, boiler)
        coordinator.async_set_updated_data(coordinator.data)
        await hass.async_block_till_done()
        return metered(hass, entry)

    state = metered(hass, entry)
    assert float(state.state) == pytest.approx(0.479)
    assert state.attributes["unit_of_measurement"] == "kW"
    assert state.attributes["origin"] == "computed"
    set_meters(hass, "900", "0.1")
    await hass.async_block_till_done()
    assert float(metered(hass, entry).state) == pytest.approx(0.479), "only a heat pump reading updates it"
    assert float((await read("900", "0.1")).state) == pytest.approx(0.8)
    for meter, boiler in (("unavailable", "0.1"), ("900", "unknown")):
        state = await read(meter, boiler)
        assert state.state == "unknown" and state.attributes["reason_code"] == "input_unavailable"
    hass.states.async_remove(METER)
    coordinator.async_set_updated_data(coordinator.data)
    await hass.async_block_till_done()
    assert metered(hass, entry).attributes["reason_code"] == "input_unavailable"


# DHF-TEST: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-269
async def test_meter_alone_and_no_meter(hass, start_emulator):
    set_meters(hass, "579.4", "0.1")
    emulator = await start_emulator(PROFILE_615)
    entry = await setup_with_options(hass, emulator, {POWER_METER: METER})
    assert float(metered(hass, entry).state) == pytest.approx(0.579)
    hass.config_entries.async_update_entry(entry, options={})
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert metered(hass, entry) is None
