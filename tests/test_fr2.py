"""Settings of the circuit 2 pump FR2 (requirement-45)."""
import pytest

from custom_components.genesis_wp import capability_overrides, fr2_flow
from custom_components.genesis_wp.config_flow import fr2_options
from custom_components.genesis_wp.const import DOMAIN
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from .harness import PROFILE_615
from .helpers import setup_entry

CONSTANT_1 = {"fr2_mode": "constant_pressure", "fr2_level": "i"}
READING = {**CONSTANT_1, "fr2_display_flow": 0.8}


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273
def test_display_reading_sets_the_flow_and_places_a_later_setting_on_the_curve():
    stored, errors = fr2_options(READING, {})
    assert errors == {} and READING.items() <= stored.items()
    flow = fr2_flow(stored)
    assert (flow.flow, flow.source) == (pytest.approx(800 / 60, abs=0.01), "display")

    same, errors = fr2_options(CONSTANT_1, stored)
    assert errors == {} and "fr2_display_flow" not in same
    assert (fr2_flow(same).flow, fr2_flow(same).source) == (pytest.approx(800 / 60, rel=0.02), "curve")

    higher, errors = fr2_options({**CONSTANT_1, "fr2_level": "ii"}, stored)
    assert errors == {} and higher["fr2_circuit_k"] == stored["fr2_circuit_k"]
    assert fr2_flow(higher).flow > flow.flow and fr2_flow(higher).source == "curve"


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def test_settings_without_a_usable_flow_are_refused():
    stored, _ = fr2_options(READING, {})
    assert fr2_options({"fr2_display_flow": 0.8}, {})[1] == {"fr2_mode": "fr2_incomplete", "fr2_level": "fr2_incomplete"}
    assert fr2_options({"fr2_mode": "constant_pressure"}, {})[1] == {"fr2_level": "fr2_incomplete"}
    assert fr2_options(CONSTANT_1, {})[1] == {"fr2_display_flow": "fr2_reading_needed"}
    assert fr2_options({"fr2_mode": "constant_curve", "fr2_level": "i"}, stored)[1] == {"fr2_display_flow": "fr2_reading_needed"}
    assert fr2_options({**READING, "fr2_level": "ii"}, stored)[1] == {"fr2_display_flow": "fr2_reading_outdated"}
    assert fr2_options({**READING, "fr2_level": "ii", "fr2_display_flow": 1.1}, stored)[1] == {}
    assert fr2_options({**READING, "fr2_display_flow": float("nan")}, {})[1] == {"fr2_display_flow": "nonfinite_number"}


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-275
async def test_saving_the_settings_starts_the_circuit_2_estimate(hass, start_emulator):
    entry = await setup_entry(hass, await start_emulator(PROFILE_615), {})
    entity_id = er.async_get(hass).async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_derived_hc2_return")
    state = hass.states.get(entity_id)
    assert state.state == "unavailable"
    assert state.attributes["circuit_flow"] is None and state.attributes["circuit_flow_source"] is None
    assert state.attributes["reason_code"] == "not_configured"
    assert hass.data[DOMAIN][entry.entry_id].hc2_estimator is None

    form = await hass.config_entries.options.async_init(entry.entry_id)
    refused = await hass.config_entries.options.async_configure(form["flow_id"], CONSTANT_1)
    assert refused["errors"] == {"fr2_display_flow": "fr2_reading_needed"}
    saved = await hass.config_entries.options.async_configure(form["flow_id"], {"buffer_volume": 300, **READING})
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    attributes = hass.states.get(entity_id).attributes
    assert attributes["circuit_flow"] == pytest.approx(800 / 60, abs=0.01) and attributes["circuit_flow_source"] == "display"
    assert hass.data[DOMAIN][entry.entry_id].hc2_estimator.circuit_flow == pytest.approx(800 / 60, abs=0.01)


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-275
def test_invalid_stored_settings_give_no_flow():
    assert fr2_flow({}) is None
    assert fr2_flow({"circuit_flow": 18.33}) is None
    assert fr2_flow({**READING, "fr2_level": "iv"}) is None


def test_plant_options_are_not_taken_for_module_choices(caplog):
    assert capability_overrides({**fr2_options(READING, {})[0], "buffer_volume": 300, "power_meter": "sensor.a"}) == {}
    assert not caplog.records
