"""Settings of the circuit 2 pump FR2, which has no register (requirement-45).

The user marks the active setting (mode and level) and can enter the flow the pump shows for each
setting. Calculated flows come from the library.
"""
import logging
import math

from genesis_wp.hc2_pump import Hc2FlowRow, Hc2PumpFlow, PumpLevel, PumpMode, hc2_flow_table

FR2_SETTING = "fr2_setting"
SETTINGS = {f"{mode.value}_{level.value}": (mode, level) for mode in PumpMode for level in PumpLevel}
READINGS = {name: f"fr2_flow_{name}" for name in SETTINGS}  # option keys, [m³/h] as the pump shows it
# The single form of change_request-121; read until the next save.
SINGLE_FORM = ("fr2_mode", "fr2_level", "fr2_display_flow")
FR2_OPTIONS = frozenset({FR2_SETTING, *READINGS.values(), *SINGLE_FORM, "fr2_circuit_k"})
CUBIC_METERS_PER_HOUR = 0.06  # per L/min

_LOGGER = logging.getLogger(__name__)


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273
def stored_settings(options) -> tuple[str | None, dict[str, float]]:
    """The marked setting and the readings in ``options``."""
    active = options.get(FR2_SETTING)
    readings = {name: options[key] for name, key in READINGS.items() if options.get(key) is not None}
    mode, level, reading = (options.get(key) for key in SINGLE_FORM)
    if active is None and not readings and mode and level:
        active = f"{mode}_{level}"
        if reading is not None:
            readings = {active: reading}
    return active, readings


def flow_table(readings) -> dict[str, Hc2FlowRow]:
    """The library's row per setting; ValueError for an invalid reading."""
    rows = hc2_flow_table({SETTINGS[name]: value for name, value in readings.items()})
    return {name: rows[key] for name, key in SETTINGS.items()}


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-275
def fr2_flow(options) -> Hc2PumpFlow | None:
    """The library's circuit 2 flow for the marked setting; None when none is marked."""
    active, readings = stored_settings(options)
    if active is None:
        return None
    try:
        return flow_table(readings)[active].used
    except (KeyError, ValueError):
        _LOGGER.warning("Ignoring invalid FR2 pump settings")
        return None


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def validate(user_input) -> tuple[dict[str, object], dict[str, str]]:
    """The FR2 options to store, and the errors per field."""
    values = {key: user_input[key] for key in (FR2_SETTING, *READINGS.values()) if user_input.get(key) is not None}
    errors = {key: "nonfinite_number" for key in READINGS.values() if key in values and not math.isfinite(values[key])}
    active, readings = stored_settings(values)
    if not errors and active is not None and flow_table(readings)[active].used.flow is None:
        errors[READINGS[active]] = "fr2_reading_needed"
    return ({}, errors) if errors else (values, {})


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
def calculated_flows(readings) -> dict[str, list[float] | None]:
    """Lowest and highest calculated flow per setting [m³/h], as the form shows them."""
    try:
        rows = flow_table(readings)
    except (KeyError, ValueError):
        return dict.fromkeys(SETTINGS)
    return {
        name: None if row.curve_range is None else [round(flow * CUBIC_METERS_PER_HOUR, 1) for flow in row.curve_range]
        for name, row in rows.items()
    }
