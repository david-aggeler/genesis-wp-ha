"""Heating curve chart of the panel (requirement-11)."""

from __future__ import annotations

import json
from pathlib import Path

from .node_harness import run_node_harness

GEOMETRY_CHECK = Path(__file__).parent / "frontend" / "curve_geometry.mjs"
EXTRAS_CHECK = Path(__file__).parent / "frontend" / "curve_extras.mjs"
CARD = Path(__file__).parents[1] / "custom_components" / "genesis_wp" / "frontend" / "genesis-wp-heating-curve-card.js"


# DHF-REQ: genesis-wp-ha/requirement-11
# DHF-TEST: genesis-wp-ha/requirement-11 genesis-wp-ha/ac-36 genesis-wp-ha/ac-38
def test_curve_and_operating_point_geometry():
    output = run_node_harness(GEOMETRY_CHECK, CARD)
    assert json.loads(output) == {
        "geometry_verified": True,
        "curves": 1,
        "dots": 7,
        "markers": 1,
        "x_label": True,
        "y_label": True,
        "overlay": {"svgs": 1, "curves": 2, "dots": 14, "markers": 2, "legend": 2, "in_plot": True},
    }


# DHF-REQ: genesis-wp-ha/requirement-25
# DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-98 genesis-wp-ha/ac-99 genesis-wp-ha/ac-100
def test_curve_limits_stop_and_measured_tick():
    output = run_node_harness(EXTRAS_CHECK, CARD)
    assert output.strip() == "ok", output


# DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
def test_pump_diagram():
    output = run_node_harness(Path(__file__).parent / "frontend" / "pump_card.mjs", CARD.parent / "genesis-wp-pump-card.js")
    assert output.strip() == "ok", output


def test_card_module_is_ascii():
    """Served without a charset, so non-ASCII bytes would decode differently per consumer (issue-6)."""
    CARD.read_bytes().decode("ascii")
