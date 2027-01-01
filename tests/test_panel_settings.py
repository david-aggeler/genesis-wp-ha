"""The panel's Settings tab (requirement-42)."""
from pathlib import Path

from homeassistant.setup import async_setup_component

from .harness import PROFILE_615
from .helpers import setup_entry
from .node_harness import run_node_harness

ROOT = Path(__file__).parents[1]
FLOW = "/api/config/config_entries/options/flow"


# DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-265 genesis-wp-ha/ac-266 genesis-wp-ha/ac-267
def test_settings_element():
    run_node_harness(
        ROOT / "tests/frontend/settings.mjs", ROOT / "custom_components/genesis_wp/frontend/genesis-wp-settings.js"
    )


# DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-266
async def test_options_flow_over_rest_has_the_shape_the_tab_reads(hass, start_emulator, hass_client):
    entry = await setup_entry(hass, await start_emulator(PROFILE_615))
    assert await async_setup_component(hass, "config", {})
    client = await hass_client()
    form = await (await client.post(FLOW, json={"handler": entry.entry_id})).json()
    assert form["type"] == "form" and form["step_id"] == "init"
    fields = {field["name"]: field for field in form["data_schema"]}
    for name, field in fields.items():
        kinds = {"boolean"} if field.get("type") == "boolean" else set(field.get("selector", {}))
        assert len(kinds & {"boolean", "select", "number", "entity"}) == 1, name
    meter = fields["power_meter"]["selector"]["entity"]
    assert meter["device_class"] == ["power"] and isinstance(meter["exclude_entities"], list)
    assert next(f for f in fields.values() if "select" in f.get("selector", {}))["selector"]["select"]["translation_key"] == "module"
    values = {
        name: field["default"] for name, field in fields.items() if "default" in field
    } | {"buffer_volume": 250, "buffer_reference_offset": 99}
    refused = await client.post(f"{FLOW}/{form['flow_id']}", json=values)
    assert refused.status == 400
    assert "buffer_reference_offset" in (await refused.json())["errors"]
    values["buffer_reference_offset"] = 2.3
    failed = await (await client.post(f"{FLOW}/{form['flow_id']}", json=values)).json()
    assert failed["errors"] == {"buffer_reference_offset": "invalid_buffer_reference_offset"}
    values["buffer_reference_offset"] = 2
    saved = await (await client.post(f"{FLOW}/{form['flow_id']}", json=values)).json()
    assert saved["type"] == "create_entry"
    await hass.async_block_till_done()
    assert entry.options["buffer_volume"] == 250
