"""Origin and missing-value reason of every entity, as the library declares them (requirement-40)."""
import json
from pathlib import Path

import pytest
from genesis_wp.const import KEY_ADDRESS, KEY_REG_TYPE, REGISTERS
from genesis_wp.provenance import COMPUTED, ESTIMATED, REASONS, value_origin
from homeassistant.helpers import entity_registry as er

from custom_components.genesis_wp.const import DOMAIN

from .harness import PROFILES
from .helpers import setup_entry
from .node_harness import run_node_harness

ROOT = Path(__file__).parents[1]
# The integration's derived sensors and the library key each one shows. The two daily heats are
# integrals, declared by integral_origin: an estimated power gives an estimate, a reading a computed sum.
DERIVED = {
    "derived_condenser_flow": "condenser_flow",
    "derived_brine_flow": "brine_flow",
    "derived_hc2_return": "hc2_return_temperature",
    "derived_hc2_flow": "hc2_circuit_flow",
    "derived_heat_to_rooms": "hc2_heat",
    "derived_hc2_room_set_point": "hc2_room_set_point",
    "derived_starts_today": "starts_today",
    "derived_hot_water_starts_today": "hot_water_starts_today",
    "derived_short_heating_runs_today": "short_heating_runs_today",
    "derived_running_hours_today": "running_hours_today",
    "derived_heating_run_minimum": "heating_run_minimum",
    "derived_heating_run_mean": "heating_run_mean",
    "derived_heating_run_maximum": "heating_run_maximum",
    "derived_last_run_length": "last_run_length",
    "derived_last_discharge_restart_margin": "last_restart_margin",
    "derived_median_restart_margin_today": "median_restart_margin_today",
    "derived_buffer_judgement": "buffer_judgement",
    "derived_curve_gap": "curve_gap",
    "derived_brine_temperature_difference": "brine_temperature_difference",
    "derived_ground_heat": "ground_heat",
}
INTEGRALS = {"derived_heat_to_rooms_today": ESTIMATED, "derived_heat_produced_today": COMPUTED}


async def _anchored(hass, start_emulator, profile):
    """Set up an entry with every entity enabled; its coordinator and states by frontend anchor."""
    entry = await setup_entry(hass, await start_emulator(profile))
    registry = er.async_get(hass)
    for entity in er.async_entries_for_config_entry(registry, entry.entry_id):
        if entity.disabled_by:
            registry.async_update_entity(entity.entity_id, disabled_by=None)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    coordinator = hass.data[DOMAIN][entry.entry_id]
    ids = [e.entity_id for e in er.async_entries_for_config_entry(registry, entry.entry_id)]
    states = [state for entity_id in ids if (state := hass.states.get(entity_id)) and "register" in state.attributes]
    return coordinator, {state.attributes["register"]: state for state in states}


# DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-240
@pytest.mark.parametrize("profile", PROFILES)
async def test_every_entity_carries_the_declared_origin(hass, start_emulator, profile):
    coordinator, states = await _anchored(hass, start_emulator, profile)
    keys = {f"{spec[KEY_REG_TYPE]}_{spec[KEY_ADDRESS]}": key for key, spec in REGISTERS.items() if spec[coordinator.kind]}
    assert {register for register in states if register.startswith("derived_")} == {*DERIVED, *INTEGRALS}
    assert any(state.state == "unavailable" for state in states.values())
    for register, state in states.items():
        expected = INTEGRALS.get(register) or value_origin(coordinator.kind, DERIVED.get(register) or keys[register])
        assert state.attributes["origin"] == expected, register


# DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-263
async def test_estimated_values_are_named_estimated(hass, start_emulator):
    _, states = await _anchored(hass, start_emulator, PROFILES[0])
    names = {
        language: json.loads((ROOT / f"custom_components/genesis_wp/translations/{language}.json").read_text())["entity"]["sensor"]
        for language in ("en", "de")
    }
    estimated = {register for register, state in states.items() if state.attributes["origin"] == ESTIMATED}
    assert {"derived_heat_to_rooms", "derived_heat_to_rooms_today", "derived_hc2_room_set_point"} <= estimated
    for register in DERIVED.keys() | INTEGRALS.keys():
        marked = register in estimated
        assert names["en"][register]["name"].startswith("Estimated ") is marked, register
        assert names["de"][register]["name"].startswith("Geschätzt") is marked, register
        assert ("_estimated_" in states[register].entity_id) is marked, register


# DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-238
@pytest.mark.parametrize("profile", PROFILES)
async def test_missing_values_carry_the_library_reason(hass, start_emulator, profile):
    coordinator, states = await _anchored(hass, start_emulator, profile)
    for register, state in states.items():
        reason = state.attributes.get("reason_code")
        assert reason is None or (reason in REASONS and state.state in ("unknown", "unavailable")), register
        if state.state == "unavailable" and not register.startswith("derived_"):
            assert reason is not None, register
    assert states["derived_last_run_length"].attributes["reason_code"] == "no_completed_run"
    assert states["derived_condenser_flow"].attributes["reason_code"] == "warming_up"
    assert states["derived_hc2_room_set_point"].attributes["reason_code"] == "not_calibrated"


# DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-239
async def test_no_reason_while_the_plant_cannot_be_read(hass, start_emulator):
    coordinator, states = await _anchored(hass, start_emulator, PROFILES[0])
    entity_id = states["derived_last_run_length"].entity_id
    assert hass.states.get(entity_id).attributes["reason_code"] == "no_completed_run"
    coordinator.async_set_update_error(OSError("connection lost"))
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state.state == "unavailable"
    assert "reason_code" not in state.attributes
    assert state.attributes["origin"] == COMPUTED


# DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-237
# DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-238
def test_every_reason_and_derived_value_has_a_text_in_both_languages():
    registers = [*((register, "computed") for register in (*DERIVED, "derived_metered_power")), *INTEGRALS.items()]
    texts = json.loads(run_node_harness(
        ROOT / "tests/frontend/provenance.mjs", ROOT / "custom_components/genesis_wp/frontend/labels.js",
        stdin=json.dumps({"reasons": REASONS, "registers": registers}),
    ))
    for kind, names in (("reasons", REASONS), ("basis", registers)):
        for name, english, german in zip(names, texts["en"][kind], texts["de"][kind], strict=True):
            assert english and german and english != german, name
