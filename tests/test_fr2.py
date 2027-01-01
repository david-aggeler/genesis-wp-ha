"""Settings of the circuit 2 pump FR2 (requirement-45)."""
import pytest

from custom_components.genesis_wp import capability_overrides
from custom_components.genesis_wp.const import DOMAIN
from custom_components.genesis_wp.fr2 import READINGS, calculated_flows, fr2_flow, stored_settings, validate
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

from .harness import PROFILE_615
from .helpers import setup_entry

CONSTANT_1 = {"fr2_setting": "constant_pressure_i"}
READING = {**CONSTANT_1, "fr2_flow_constant_pressure_i": 0.8}
BOTH = {**READING, "fr2_flow_proportional_pressure_ii": 1.1}
SINGLE_FORM = {"fr2_mode": "constant_pressure", "fr2_level": "i", "fr2_display_flow": 0.8, "fr2_circuit_k": 2.344}


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273
def test_marked_setting_uses_its_reading_else_the_calculated_flow():
    stored, errors = validate(BOTH)
    assert errors == {} and stored == BOTH
    assert (fr2_flow(stored).flow, fr2_flow(stored).source) == (pytest.approx(800 / 60, abs=0.01), "display")
    back, errors = validate({**BOTH, "fr2_setting": "proportional_pressure_ii"})
    assert errors == {} and fr2_flow(back).flow == pytest.approx(1100 / 60, abs=0.01)
    assert back["fr2_flow_constant_pressure_i"] == 0.8
    higher, errors = validate({**BOTH, "fr2_setting": "constant_pressure_ii"})
    assert errors == {} and fr2_flow(higher).source == "curve" and fr2_flow(higher).flow > 800 / 60


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273
def test_single_form_counts_as_the_marked_setting_with_its_reading():
    assert stored_settings(SINGLE_FORM) == ("constant_pressure_i", {"constant_pressure_i": 0.8})
    assert fr2_flow(SINGLE_FORM).source == "display"
    assert stored_settings({**SINGLE_FORM, "fr2_flow_constant_pressure_i": 0.9}) == (None, {"constant_pressure_i": 0.9})


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def test_settings_without_a_usable_flow_are_refused():
    assert validate({}) == ({}, {})
    assert validate(CONSTANT_1) == ({}, {"fr2_flow_constant_pressure_i": "fr2_reading_needed"})
    assert validate({**READING, "fr2_setting": "constant_curve_i"}) == ({}, {"fr2_flow_constant_curve_i": "fr2_reading_needed"})
    assert validate({**READING, "fr2_flow_constant_curve_i": float("nan")}) == ({}, {"fr2_flow_constant_curve_i": "nonfinite_number"})
    readings_only = {"fr2_flow_constant_pressure_i": 0.8}
    assert validate(readings_only) == (readings_only, {}) and fr2_flow(readings_only) is None


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
def test_calculated_flows_per_setting():
    assert set(calculated_flows({}).values()) == {None}
    flows = calculated_flows({"constant_pressure_i": 0.8, "proportional_pressure_ii": 1.1})
    assert list(flows) == list(READINGS) and len(flows) == 9
    assert flows["constant_curve_i"] is None
    assert flows["constant_pressure_ii"] == [1.1, 1.3]
    low, high = calculated_flows({"constant_pressure_i": 0.8})["constant_pressure_ii"]
    assert low == high


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-274 genesis-wp-ha/ac-275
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
    assert refused["errors"] == {"fr2_flow_constant_pressure_i": "fr2_reading_needed"}
    saved = await hass.config_entries.options.async_configure(form["flow_id"], {"buffer_volume": 300, **BOTH})
    assert saved["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    attributes = hass.states.get(entity_id).attributes
    assert attributes["circuit_flow"] == pytest.approx(800 / 60, abs=0.01) and attributes["circuit_flow_source"] == "display"
    assert hass.data[DOMAIN][entry.entry_id].hc2_estimator.circuit_flow == pytest.approx(800 / 60, abs=0.01)

    form = await hass.config_entries.options.async_init(entry.entry_id)
    fields = {str(key): key.description for key in form["data_schema"].schema}
    assert fields["fr2_setting"]["suggested_value"] == "constant_pressure_i"
    assert fields["fr2_flow_proportional_pressure_ii"]["suggested_value"] == 1.1
    assert fields["fr2_flow_constant_pressure_ii"] == {"suggested_value": None, "calculated": [1.1, 1.3]}


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-275
def test_invalid_stored_settings_give_no_flow():
    assert fr2_flow({}) is None
    assert fr2_flow({"circuit_flow": 18.33}) is None
    assert fr2_flow({**READING, "fr2_setting": "constant_pressure_iv"}) is None
    assert fr2_flow({**SINGLE_FORM, "fr2_level": "iv"}) is None
    assert fr2_flow({**CONSTANT_1, "fr2_flow_constant_pressure_i": -1}) is None


def test_plant_options_are_not_taken_for_module_choices(caplog):
    assert capability_overrides({**BOTH, **SINGLE_FORM, "buffer_volume": 300, "power_meter": "sensor.a"}) == {}
    assert not caplog.records
