"""Ground loop sensors show the library's values (requirement-41)."""
import pytest
from genesis_wp import ground_loop
from homeassistant.helpers import entity_registry as er

from custom_components.genesis_wp.const import DOMAIN

from .harness import PROFILES
from .helpers import setup_entry

VALUES = {
    "brine_temperature_difference": (ground_loop.brine_temperature_difference, ground_loop.BRINE_PUMP, "K"),
    "ground_heat": (ground_loop.ground_heat, ground_loop.COMPRESSOR, "kW"),
}


# DHF-TEST: genesis-wp-ha/requirement-41 genesis-wp-ha/ac-264
@pytest.mark.parametrize("profile", PROFILES)
async def test_ground_loop_sensors_show_the_library_values(hass, start_emulator, profile):
    entry = await setup_entry(hass, await start_emulator(profile))
    coordinator = hass.data[DOMAIN][entry.entry_id]
    for key, (function, gate, unit) in VALUES.items():
        entity_id = er.async_get(hass).async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_derived_{key}")
        assert entity_id, "enabled by default"
        state = hass.states.get(entity_id)
        value = function(coordinator.data, coordinator.thermia.unread).value
        assert value is not None and float(state.state) == value
        assert state.attributes["unit_of_measurement"] == unit

        coordinator.async_set_updated_data({**coordinator.data, gate: False})
        await hass.async_block_till_done()
        state = hass.states.get(entity_id)
        assert state.state == "unknown"
        assert state.attributes["reason_code"] == "conditions_not_met"
