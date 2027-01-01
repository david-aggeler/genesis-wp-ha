"""Settings of the circuit 2 pump FR2 (requirement-45)."""
import pytest
from genesis_wp.hc2_pump import PumpLevel, PumpMode, hc2_circuit_flow

from custom_components.genesis_wp import capability_overrides
from custom_components.genesis_wp.const import DOMAIN
from custom_components.genesis_wp.fr2 import TOTAL_VALVES, stored_settings, validate
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from .harness import PROFILE_615
from .helpers import setup_entry

CONSTANT_1 = {"fr2_setting": "constant_pressure_i"}
VALVES = [f"switch.valve_{n}" for n in range(1, 12)]
WITH_VALVES = {**CONSTANT_1, "fr2_valves": VALVES}


def modeled(count):
    """The library's flow for constant pressure I [L/min]."""
    return hc2_circuit_flow(PumpMode.CONSTANT_PRESSURE, PumpLevel.I, count).flow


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
    assert state.attributes.get("reason_code") not in ("input_unavailable", "no_open_valves")
    assert hass.data[DOMAIN][entry.entry_id] is coordinator
    assert coordinator.hc2_estimator is estimator and coordinator.rooms_heat is rooms_heat


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def test_only_all_valves_or_none_are_accepted():
    assert validate({}) == ({}, {})
    assert validate(CONSTANT_1) == (CONSTANT_1, {}) == validate({**CONSTANT_1, "fr2_valves": []})
    assert validate(WITH_VALVES) == (WITH_VALVES, {})
    for valves in (VALVES[:10], [*VALVES, "switch.other"], [*VALVES[:10], VALVES[0]]):
        assert validate({**CONSTANT_1, "fr2_valves": valves}) == ({}, {"fr2_valves": "fr2_valve_count"})


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-274 genesis-wp-ha/ac-275
async def test_saving_the_settings_starts_the_circuit_2_estimate(hass, start_emulator):
    entry = await setup_entry(hass, await start_emulator(PROFILE_615), {})
    state = hc2_return(hass, entry)
    assert state.state == "unavailable"
    assert state.attributes["circuit_flow"] is None and state.attributes["reason_code"] == "not_configured"
    assert hass.data[DOMAIN][entry.entry_id].hc2_estimator is None

    form = await hass.config_entries.options.async_init(entry.entry_id)
    refused = await hass.config_entries.options.async_configure(
        form["flow_id"], {**CONSTANT_1, "fr2_valves": VALVES[:3]}
    )
    assert refused["errors"] == {"fr2_valves": "fr2_valve_count"}
    saved = await hass.config_entries.options.async_configure(form["flow_id"], {"buffer_volume": 300, **CONSTANT_1})
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    attributes = hc2_return(hass, entry).attributes
    assert attributes["circuit_flow"] == modeled(11) and attributes["open_valves"] is None

    set_valves(hass, 10)
    form = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(form["flow_id"], {"buffer_volume": 300, **WITH_VALVES})
    await hass.async_block_till_done()
    attributes = hc2_return(hass, entry).attributes
    assert (attributes["circuit_flow"], attributes["open_valves"]) == (modeled(10), 10)
    form = await hass.config_entries.options.async_init(entry.entry_id)
    fields = {str(key): key.description for key in form["data_schema"].schema}
    assert fields["fr2_setting"]["suggested_value"] == "constant_pressure_i"
    assert fields["fr2_valves"]["suggested_value"] == VALVES


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-275
def test_invalid_stored_settings_give_no_setting(caplog):
    assert TOTAL_VALVES == 11
    assert stored_settings({"circuit_flow": 18.33}) == (None, [])
    assert not caplog.records
    assert stored_settings({"fr2_setting": "constant_pressure_iv"}) == (None, [])
    assert stored_settings({**CONSTANT_1, "fr2_valves": VALVES[:3]}) == (None, VALVES[:3])
    assert len(caplog.records) == 2


def test_plant_options_are_not_taken_for_module_choices(caplog):
    assert capability_overrides({**WITH_VALVES, "buffer_volume": 300, "power_meter": "sensor.a"}) == {}
    assert not caplog.records
