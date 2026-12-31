"""Translation coverage and the owner's generated review table."""

import ast
import json
from pathlib import Path
import subprocess
import sys

import pytest
from genesis_wp.groups import CATEGORIES
from homeassistant.helpers import entity_registry as er

from .harness import PROFILES
from .helpers import setup_entry

ROOT = Path(__file__).parents[1]
COMPONENT = ROOT / "custom_components/genesis_wp"
SOURCE, ENGLISH, GERMAN = [
    json.loads((COMPONENT / path).read_text())
    for path in ("strings.json", "translations/en.json", "translations/de.json")
]


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-215
@pytest.mark.parametrize("profile", PROFILES)
async def test_entity_names(hass, start_emulator, profile):
    entry = await setup_entry(hass, await start_emulator(profile))
    entities = er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
    assert entities
    assert "input_smart_grid_state" in {entity.translation_key for entity in entities}
    for entity in entities:
        assert entity.translation_key, entity.entity_id
        for catalog in (ENGLISH, GERMAN):
            assert catalog["entity"][entity.domain][entity.translation_key]["name"].strip()


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-215
def test_name_sources():
    assert SOURCE == ENGLISH
    for catalog in (ENGLISH, GERMAN):
        for category in set(CATEGORIES) | {"external_heater"}:
            assert catalog["device"][category]["name"].strip()
    for path in COMPONENT.glob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if isinstance(node, (ast.Name, ast.Attribute)) and isinstance(node.ctx, ast.Store):
                assert ast.unparse(node).split(".")[-1] != "_attr_name", (path, node.lineno)


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-218
def test_translation_table(tmp_path):
    output = tmp_path / "translations.md"
    subprocess.run([sys.executable, ROOT / "scripts/translation_table.py", output], check=True)
    assert output.read_bytes() == (ROOT / "docs/translations.md").read_bytes()
    table = output.read_text()
    _assert_entity_rows(table, ENGLISH["entity"])
    lines = table.splitlines()
    assert "| input 82 | — | input_smart_grid_state | Smart Grid state | Smart-Grid-Zustand |" in lines
    assert "| input 82 | 5 | input_smart_grid_state.comfort | Comfort | Komfort |" in lines
    assert "| input 1 | — | heatpump | Heatpump | Wärmepumpe |" in lines
    assert "| input 1 | 3 | heatpump.hot_water | Hot water | Warmwasser |" in lines
    assert (
        "| input 1 | — | input_first_prioritised_demand | First prioritized demand "
        "| Erste priorisierte Anforderung |"
    ) in lines
    assert (
        "| input 1 | 3 | input_first_prioritised_demand.hot_water | Hot water | Warmwasser |"
    ) in lines


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-218
@pytest.mark.parametrize("separator", ["\n", "\r", "\r\n"])
def test_translation_table_rejects_multiline_label(monkeypatch, separator):
    from scripts import translation_table

    row = ("input 1", "—", "supply", "Supply", f"Heizkreis{separator}Vorlauf")
    monkeypatch.setattr(translation_table, "rows", lambda: [row])
    with pytest.raises(ValueError, match="supply"):
        translation_table.generate()


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-218
def test_translation_table_literal_bars(monkeypatch):
    from scripts import translation_table

    rows = [
        ("Input 1", "—", "demand", "A | B", "Bedarf"),
        ("Input 1", "3", "demand.hot_water", "C|D", "Warmwasser"),
    ]
    monkeypatch.setattr(translation_table, "rows", lambda: rows)
    table = translation_table.generate()
    assert r"| Input 1 | — | demand | A \| B | Bedarf |" in table
    assert r"| Input 1 | 3 | demand.hot_water | C\|D | Warmwasser |" in table
    _assert_entity_rows(table, {
        "sensor": {"demand": {"name": "A | B", "state": {"hot_water": "C|D"}}}
    })


def _assert_entity_rows(table, entities):
    rows = [line.replace(r"\|", "|") for line in table.splitlines()]
    for platform in entities.values():
        for key, item in platform.items():
            assert any(f"| — | {key} | {item['name']} |" in row for row in rows)
            for state, label in item.get("state", {}).items():
                assert any(f"| {key}.{state} | {label} |" in row for row in rows)


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-257
def test_shared_heating_curve_names():
    expected = {
        "en": ("Selected heat curve (both circuits)", "Heat curve outdoor temperature point {} (both circuits)"),
        "de": ("Gewählte Heizkurve (beide Heizkreise)", "Aussentemperaturpunkt {} der Heizkurve (beide Heizkreise)"),
    }
    for language, (curve, point) in expected.items():
        catalog = json.loads((ROOT / f"custom_components/genesis_wp/translations/{language}.json").read_text(encoding="utf-8"))
        names = catalog["entity"]["sensor"]
        assert names["input_selected_heat_curve"]["name"] == curve
        for n in range(1, 8):
            assert names[f"input_heat_curve_x_coordinate_{n}"]["name"] == point.format(n)


# DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-258
def test_swiss_german_spelling():
    texts = [COMPONENT / "translations/de.json", *sorted((COMPONENT / "frontend").glob("*.js"))]
    assert len(texts) > 1
    found = [path.name for path in texts if any(s in path.read_text() for s in ("ß", "\\u00df", "\\u00DF"))]
    assert not found, "German texts use Swiss spelling, ss instead of ß"
