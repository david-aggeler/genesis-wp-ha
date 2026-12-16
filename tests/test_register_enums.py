"""Enum sensors expose library keys and translated display states."""
import json
from unittest.mock import MagicMock

import pytest
from genesis_wp import const as c
from homeassistant.components.sensor import SensorDeviceClass

from custom_components.genesis_wp import sensor
from custom_components.genesis_wp.const import DOMAIN
from .harness import PROFILES, WPE_I_KIND
from .helpers import setup_entry
from .test_devices import INTEGRATION, register_entities


CATALOGS = [
    json.loads((INTEGRATION / path).read_text())["entity"]["sensor"]
    for path in ("strings.json", "translations/en.json", "translations/de.json")
]


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-216
@pytest.mark.parametrize("model", c.MODEL_NAMES)
async def test_model_enum_options(hass, model):
    """Exercise platform setup also for models without emulator profiles."""
    coordinator = MagicMock(
        kind=model, excluded=set(), flow_estimators={}, supports_hc2_return=False,
        rooms_heat=None, produced_heat=None, run_tracker=None, buffer_use=None,
        supports_curve_gap=False, setup_entity_ids={},
    )
    coordinator.unique_id.side_effect = lambda name: name
    entry = MagicMock(entry_id="model_test")
    hass.data[DOMAIN] = {entry.entry_id: coordinator}
    added = []
    await sensor.async_setup_entry(hass, entry, lambda entities, _: added.extend(entities))
    sensors = {entity.unique_id: entity for entity in added}
    for name, spec in c.REGISTERS.items():
        table = spec.get(c.KEY_ENUM, {}).get(model)
        if table:
            entity = sensors[name]
            assert entity.device_class == SensorDeviceClass.ENUM
            assert set(entity.options) == set(table.values())
            for catalog in CATALOGS:
                translations = catalog[entity.translation_key]["state"]
                for key in table.values():
                    assert translations[key].strip()
        elif name == c.ATTR_INPUT_FIRST_PRIORITISED_DEMAND:
            coordinator.data = {name: "Hot water"}
            assert sensors[name].device_class != SensorDeviceClass.ENUM
            assert sensors[name].native_value == "Hot water"


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-216
@pytest.mark.parametrize("profile", PROFILES)
async def test_register_enums(hass, start_emulator, profile):
    emu = await start_emulator(profile, overrides={
        ("input_registers", 1): 3, ("input_registers", 55): 123,
        ("input_registers", 413): 0xFFFF,
    })
    entry = await setup_entry(hass, emu)
    entities = register_entities(hass, entry)
    for name, spec in c.REGISTERS.items():
        tables = spec.get(c.KEY_ENUM, {})
        if not tables:
            continue
        entity = entities[name]
        state = hass.states.get(entity.entity_id)
        attrs = state.attributes
        assert attrs["device_class"] == SensorDeviceClass.ENUM, name
        assert "state_class" not in attrs and "unit_of_measurement" not in attrs
        assert state.state == tables[WPE_I_KIND].get(attrs["raw"], "unknown"), name
        assert set(attrs["options"]) == set(tables[WPE_I_KIND].values())
        source, english, german = [catalog[entity.translation_key]["state"] for catalog in CATALOGS]
        assert source == english
        if attrs["register"] == "input_413":
            assert (attrs["raw"], state.state) == (-1, "no_test_recorded")
            assert german[state.state] == "Kein Test erfasst"
        if attrs["register"] == "input_1":
            assert (attrs["raw"], state.state) == (3, "hot_water")
            assert german[state.state] == "Warmwasser"
        if attrs["register"] == "input_55":
            assert (attrs["raw"], state.state) == (123, "unknown")


# DHF-TEST: genesis-wp-ha/requirement-37
@pytest.mark.parametrize("model", [c.MODEL_MEGA, c.MODEL_INVERTER])
async def test_text_demand_runs(hass, monkeypatch, model):
    """Models without emulator profiles supply demand text and no labels."""
    from unittest.mock import AsyncMock
    from pytest_homeassistant_custom_component.common import MockConfigEntry
    from custom_components import genesis_wp as integration

    client = MagicMock(labels={}, unread=set(), capabilities_seen=set(), capabilities={})
    client.async_update = AsyncMock()
    monkeypatch.setattr(integration, "create_entry_client", lambda *_: client)
    entry = MockConfigEntry(domain=DOMAIN, data={integration.CONF_MODEL: model})
    entry.add_to_hass(hass)
    coordinator = integration.GenesisDataUpdateCoordinator(hass, entry, None)
    try:
        for signal, demand in [(False, "Heat"), (True, "Hot water"), (False, "Heat"),
                               (True, "Heat"), (False, "Heat")]:
            client.async_update.return_value = {
                integration.COMPRESSOR_SIGNAL: signal, integration.OPERATING_MODE: demand,
            }
            await coordinator.async_refresh()
            assert coordinator.last_update_success
        daily = coordinator.run_tracker.daily
        assert (daily.starts, daily.hot_water_starts) == (2, 1)
        assert [kind for kind, _ in daily.runs] == ["hot_water", "heating"]
    finally:
        coordinator.discard_pending_runs()
