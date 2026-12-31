"""Device card public delivery and emulator-backed rendering contract."""
import json
from pathlib import Path
from urllib.parse import urljoin

from genesis_wp import register_group
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, UrlManager
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component

from .helpers import setup_entry
from .node_harness import run_node_harness
from .harness import DERIVED_SENSOR_KEYS
from .harness import PROFILE_615
from .test_devices import register_entities, sub_devices

ROOT = Path(__file__).parents[1]
CARD = ROOT / "custom_components/genesis_wp/frontend/genesis-wp-device-card.js"


# DHF-TEST: genesis-wp-ha/requirement-18 genesis-wp-ha/ac-65
async def test_device_card_delivery(hass, hass_client, start_emulator):
    assert await async_setup_component(hass, "http", {})
    hass.data[DATA_EXTRA_MODULE_URL] = UrlManager(lambda *_: None, [])
    await setup_entry(hass, await start_emulator(PROFILE_615))
    url, = (url for url in hass.data[DATA_EXTRA_MODULE_URL].urls if url.endswith(f"/{CARD.name}"))
    response = await (await hass_client()).get(url)
    assert response.status == 200
    assert await response.read() == CARD.read_bytes()
    CARD.read_bytes().decode("ascii")
    helper = await (await hass_client()).get(urljoin(url, "./register-card.js"))
    assert helper.status == 200
    assert await helper.read() == (CARD.parent / "register-card.js").read_bytes()


# DHF-TEST: genesis-wp-ha/requirement-18 genesis-wp-ha/ac-67
# DHF-TEST: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-207
async def test_register_anchors_and_render(hass, start_emulator):
    entry = await setup_entry(hass, await start_emulator(
        PROFILE_615, capabilities={name: True for name in (
            "hot_water", "pool", "active_cooling", "passive_cooling", "electric_meter", "external_heater"
        )},
    ))
    assert {"hot_water", "cooling", "pool", "ksm", "electric_meter_and_energy", "controller"} <= set(sub_devices(hass, entry))
    registry = er.async_get(hass)
    for entity in register_entities(hass, entry).values():
        if entity.disabled_by:
            registry.async_update_entity(entity.entity_id, disabled_by=None)
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    entities = register_entities(hass, entry)
    assert entities
    for name, entity in entities.items():
        assert hass.states.get(entity.entity_id).attributes["group"] == register_group(name), name
    # Derived sensors carry a frontend anchor like the register entities.
    for e in er.async_entries_for_config_entry(registry, entry.entry_id):
        if e.unique_id.startswith(f"{entry.entry_id}_derived_"):
            entities[e.unique_id] = e
    assert {e.unique_id for e in entities.values() if "_derived_" in e.unique_id} == {
        f"{entry.entry_id}_derived_{key}" for key in DERIVED_SENSOR_KEYS
    }
    for entity in entities.values():
        state = hass.states.get(entity.entity_id)
        assert state is not None
        assert state.attributes.get("register") == entity.unique_id.removeprefix(f"{entry.entry_id}_")
        component = hass.data[entity.domain].get_entity(entity.entity_id)
        assert {"register", "origin", "reason_code"} <= component._unrecorded_attributes
    fixture = {
        "entry": entry.entry_id,
        "states": {e.entity_id: {"state": hass.states.get(e.entity_id).state,
                                  "attributes": dict(hass.states.get(e.entity_id).attributes)} for e in entities.values()},
        "entities": {e.entity_id: {"device_id": e.device_id, "disabled_by": e.disabled_by, "translation_key": e.translation_key,
                                  "name": er.async_get_unprefixed_name(hass, e)} for e in entities.values()},
        "devices": {d.id: {"identifiers": list(d.identifiers), "name": d.name} for d in [*dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id), *sub_devices(hass, entry).values()]},
    }
    # DHF-TEST: genesis-wp-ha/requirement-27 genesis-wp-ha/ac-119
    return_state = next(
        state for state in fixture["states"].values()
        if state["attributes"]["register"] == "derived_hc2_return"
    )
    assert return_state["state"] == "unavailable"
    assert return_state["attributes"]["circuit_flow"] == 18.33
    payload = json.dumps(fixture)
    run_node_harness(ROOT / "tests/frontend/device_card.mjs", CARD, stdin=payload)
    run_node_harness(
        ROOT / "tests/frontend/panel.mjs",
        CARD.parent / "genesis-wp-panel.js",
        stdin=payload,
    )
    # Loaded translations are kept for the page's lifetime, so each scenario runs in its own process.
    for scenario in ("loaded", "failed", "german_server"):
        run_node_harness(
            ROOT / "tests/frontend/panel_language.mjs",
            CARD.parent / "genesis-wp-panel.js",
            scenario,
            stdin=payload,
        )
