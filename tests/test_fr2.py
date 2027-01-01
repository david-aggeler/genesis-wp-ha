"""Settings of the circuit 2 pump FR2 (requirement-45)."""
import pytest
from genesis_wp.derived import HC2_PUMP
from genesis_wp.hc2_pump import PumpLevel, PumpMode, hc2_circuit_flow

from custom_components.genesis_wp import capability_overrides
from custom_components.genesis_wp.const import DOMAIN
from custom_components.genesis_wp.fr2 import MEASURED_VALVES, fr2_flow, stored_settings, submitted_settings
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from .harness import PROFILE_615
from .helpers import setup_entry

CONSTANT_1 = {"fr2_setting": "constant_pressure_i"}
VALVES = [f"switch.valve_{n}" for n in range(1, 12)]
MORE = [f"switch.more_{n}" for n in range(5)]
WITH_VALVES = {**CONSTANT_1, "fr2_valves": VALVES}


def modeled(count):
    """The library's flow for constant pressure I [L/min]."""
    return hc2_circuit_flow(PumpMode.CONSTANT_PRESSURE, PumpLevel.I, count).flow


def height(curve, x):
    """The curve's value at x, linear between its points."""
    (x0, y0), (x1, y1) = next(pair for pair in zip(curve, curve[1:]) if pair[0][0] <= x <= pair[1][0])
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0)


def set_valves(hass, count):
    for n, valve in enumerate(VALVES):
        hass.states.async_set(valve, "on" if n < count else "off")


def hc2_return(hass, entry):
    return hass.states.get(
        er.async_get(hass).async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_derived_hc2_return")
    )


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-275
async def test_flow_follows_the_open_valves_without_a_restart(hass, start_emulator):
    set_valves(hass, 11)
    entry = await setup_entry(hass, await start_emulator(PROFILE_615), WITH_VALVES)
    coordinator = hass.data[DOMAIN][entry.entry_id]
    estimator, rooms_heat = coordinator.hc2_estimator, coordinator.rooms_heat
    attributes = hc2_return(hass, entry).attributes
    assert (attributes["circuit_flow"], attributes["open_valves"], attributes["valves"]) == (modeled(11), 11, 11)

    async def updated():
        await coordinator.async_refresh()
        await hass.async_block_till_done()
        state = hc2_return(hass, entry)
        assert estimator.circuit_flow == state.attributes["circuit_flow"]
        return state

    set_valves(hass, 8)
    attributes = (await updated()).attributes
    assert (attributes["circuit_flow"], attributes["open_valves"]) == (modeled(8), 8) and modeled(8) < modeled(11)

    for count, broken, reason in ((8, "unavailable", "input_unavailable"), (8, "unknown", "input_unavailable"),
                                  (8, None, "input_unavailable"), (0, "off", "no_open_valves")):
        set_valves(hass, count)
        if broken is None:
            hass.states.async_remove(VALVES[0])
        else:
            hass.states.async_set(VALVES[0], broken)
        state = await updated()
        assert state.state == "unavailable" and state.attributes["circuit_flow"] is None
        assert state.attributes["reason_code"] == reason

    set_valves(hass, 1)
    state = await updated()
    assert state.attributes["circuit_flow"] == modeled(1)
    assert coordinator.circuit_flow_reason is None
    assert hass.data[DOMAIN][entry.entry_id] is coordinator
    assert coordinator.hc2_estimator is estimator and coordinator.rooms_heat is rooms_heat


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-278
async def test_circuit_2_flow_sensor(hass, start_emulator):
    set_valves(hass, 9)
    entry = await setup_entry(hass, await start_emulator(PROFILE_615), WITH_VALVES)
    coordinator = hass.data[DOMAIN][entry.entry_id]
    unique_id = f"{entry.entry_id}_derived_hc2_flow"

    def flow(pump=True):
        coordinator.async_set_updated_data({**coordinator.data, HC2_PUMP: pump})
        return hass.states.get(er.async_get(hass).async_get_entity_id("sensor", DOMAIN, unique_id))

    state = flow()
    assert float(state.state) == modeled(9) and state.attributes["unit_of_measurement"] == "L/min"
    assert state.attributes["origin"] == "estimated" and "reason_code" not in state.attributes
    # DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
    assert (state.attributes["pump_setting"], state.attributes["open_valves"], state.attributes["valves"]) == ("constant_pressure_i", 9, 11)
    flow_m3h, head = modeled(9) * 0.06, state.attributes["head"]
    for curve in ("pump_curve", "circuit_curve"):
        assert height(state.attributes[curve], flow_m3h) == pytest.approx(head, abs=0.03), curve
    assert [reading[0] for reading in state.attributes["readings"]] == [11, 1, 8]
    assert float(flow(pump=False).state) == 0
    state = flow(pump=None)
    assert state.state == "unknown" and state.attributes["reason_code"] == "input_unavailable"
    set_valves(hass, 0)
    await coordinator.async_refresh()
    state = flow()
    assert state.state == "unknown" and state.attributes["reason_code"] == "no_open_valves"
    assert state.attributes["circuit_curve"] is None and state.attributes["head"] is None and state.attributes["pump_curve"]

    hass.config_entries.async_update_entry(entry, options={})
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert er.async_get(hass).async_get_entity_id("sensor", DOMAIN, unique_id) is None, "optional"


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def test_any_number_of_valves_is_accepted():
    assert submitted_settings({}) == {}
    assert submitted_settings(CONSTANT_1) == CONSTANT_1 == submitted_settings({**CONSTANT_1, "fr2_valves": []})
    for valves in (VALVES[:1], VALVES, [*VALVES, *MORE]):
        assert submitted_settings({**CONSTANT_1, "fr2_valves": valves}) == {**CONSTANT_1, "fr2_valves": valves}
        assert fr2_flow("constant_pressure_i", 1, len(valves)).flow == modeled(1)
    assert submitted_settings({"fr2_valves": [VALVES[0], VALVES[0]]}) == {"fr2_valves": VALVES[:1]}
    assert fr2_flow("constant_pressure_i", 16, 16).flow > modeled(11)


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-274 genesis-wp-ha/ac-275
async def test_saving_the_settings_starts_the_circuit_2_estimate(hass, start_emulator):
    entry = await setup_entry(hass, await start_emulator(PROFILE_615), {})
    state = hc2_return(hass, entry)
    assert state.state == "unavailable"
    assert state.attributes["circuit_flow"] is None and state.attributes["reason_code"] == "not_configured"
    assert hass.data[DOMAIN][entry.entry_id].hc2_estimator is None

    form = await hass.config_entries.options.async_init(entry.entry_id)
    saved = await hass.config_entries.options.async_configure(form["flow_id"], {"buffer_volume": 300, **CONSTANT_1})
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    attributes = hc2_return(hass, entry).attributes
    assert attributes["circuit_flow"] == modeled(11) and attributes["open_valves"] is None

    for valves, open_count in ((VALVES[:3], 2), (VALVES, 10)):
        set_valves(hass, open_count)
        form = await hass.config_entries.options.async_init(entry.entry_id)
        saved = await hass.config_entries.options.async_configure(
            form["flow_id"], {"buffer_volume": 300, **CONSTANT_1, "fr2_valves": valves}
        )
        assert saved["type"] is FlowResultType.CREATE_ENTRY
        await hass.async_block_till_done()
        attributes = hc2_return(hass, entry).attributes
        assert attributes["circuit_flow"] == modeled(open_count)
        assert (attributes["open_valves"], attributes["valves"]) == (open_count, len(valves))
    form = await hass.config_entries.options.async_init(entry.entry_id)
    fields = {str(key): key.description for key in form["data_schema"].schema}
    assert fields["fr2_setting"]["suggested_value"] == "constant_pressure_i"
    assert fields["fr2_valves"]["suggested_value"] == VALVES


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-275
def test_invalid_stored_settings_give_no_setting(caplog):
    assert MEASURED_VALVES == 11
    assert stored_settings({"circuit_flow": 18.33}) == (None, [])
    assert not caplog.records
    assert stored_settings({"fr2_setting": "constant_pressure_iv"}) == (None, [])
    assert len(caplog.records) == 1


def test_plant_options_are_not_taken_for_module_choices(caplog):
    assert capability_overrides({**WITH_VALVES, "buffer_volume": 300, "power_meter": "sensor.a"}) == {}
    assert not caplog.records
