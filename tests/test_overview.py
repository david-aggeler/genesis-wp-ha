"""Public delivery and rendering contract for the read-only compressor and buffer overview."""
import json
from pathlib import Path
from urllib.parse import urljoin

import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, UrlManager
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component

from genesis_wp.cycles import MEAN_BANDS, RUN_BANDS

from .harness import PROFILE_615, PROFILES
from .helpers import setup_entry
from .node_harness import run_node_harness
from .test_devices import sub_devices

ROOT = Path(__file__).parents[1]
OVERVIEW = ROOT / "custom_components/genesis_wp/frontend/genesis-wp-overview.js"


# DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-147
async def test_overview_delivery(hass, hass_client, start_emulator):
    assert await async_setup_component(hass, "http", {})
    hass.data[DATA_EXTRA_MODULE_URL] = UrlManager(lambda *_: None, [])
    entry = await setup_entry(hass, await start_emulator(PROFILE_615))
    urls = hass.data[DATA_EXTRA_MODULE_URL].urls
    assert not any("overview" in url for url in urls)
    url = hass.data["frontend_panels"]["genesis-wp"].config["_panel_custom"]["module_url"]
    client = await hass_client()
    for name in (OVERVIEW.name, "overview-bands.js", "labels.js", "texts.js", "patch.js"):
        response = await client.get(urljoin(url, name))
        assert response.status == 200
        assert await response.read() == (OVERVIEW.parent / name).read_bytes()

    registry = er.async_get(hass)
    entities = er.async_entries_for_config_entry(registry, entry.entry_id)
    devices = [
        *dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id),
        *sub_devices(hass, entry).values(),
    ]
    fixture = {
        "entry": entry.entry_id,
        "entities": {e.entity_id: {"device_id": e.device_id, "disabled_by": e.disabled_by, "translation_key": e.translation_key} for e in entities},
        "devices": {d.id: {"identifiers": list(d.identifiers)} for d in devices},
        "states": {
            e.entity_id: {"state": state.state, "attributes": dict(state.attributes)}
            for e in entities if (state := hass.states.get(e.entity_id)) is not None
        },
        "bands": {"RUN_BANDS": RUN_BANDS, "MEAN_BANDS": MEAN_BANDS},
    }
    run_node_harness(ROOT / "tests/frontend/overview.mjs", OVERVIEW, stdin=json.dumps(fixture))


# DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-198
@pytest.mark.parametrize("profile", PROFILES)
@pytest.mark.parametrize(("code", "expected"), [(1, "utility_block"), (4, "normal"), (99, "unknown")])
async def test_smart_grid_mode(hass, start_emulator, profile, code, expected):
    emu = await start_emulator(profile, overrides={("input_registers", 82): code})
    entry = await setup_entry(hass, emu)
    entities = er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
    mode, = (state for entity in entities if (state := hass.states.get(entity.entity_id))
             and state.attributes.get("register") == "input_82")
    assert mode.state == expected
    assert mode.attributes["device_class"] == "enum"
    assert set(mode.attributes["options"]) == {"utility_block", "normal", "comfort", "maximum"}
    assert mode.attributes["raw"] == code
    assert "state_class" not in mode.attributes
