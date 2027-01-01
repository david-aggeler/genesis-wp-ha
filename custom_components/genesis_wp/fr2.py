"""Settings of the circuit 2 pump FR2, which has no register (requirement-45).

The user selects the pump setting (mode and level) and the switches of the floor heating valves.
The library's pump model gives the flow for the setting and the number of open valves.
"""
import logging
from dataclasses import replace

from genesis_wp.hc2_pump import (
    OWNER_CIRCUIT,
    OWNER_READINGS,
    Hc2PumpFlow,
    PumpLevel,
    PumpMode,
    circuit_curve,
    hc2_circuit_flow,
    pump_curve,
)
from homeassistant.const import STATE_OFF, STATE_ON

FR2_SETTING = "fr2_setting"
FR2_VALVES = "fr2_valves"  # switch entity IDs; on is open
FR2_OPTIONS = frozenset({FR2_SETTING, FR2_VALVES})
SETTINGS = {f"{mode.value}_{level.value}": (mode, level) for mode in PumpMode for level in PumpLevel}
MEASURED_VALVES = OWNER_CIRCUIT.total_valves  # taken as open when no valves are selected

_LOGGER = logging.getLogger(__name__)


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-275
def stored_settings(options) -> tuple[str | None, list[str]]:
    """The pump setting and the valves in ``options``; no setting when the model does not know it."""
    name, valves = options.get(FR2_SETTING), options.get(FR2_VALVES) or []
    if name is not None and name not in SETTINGS:
        _LOGGER.warning("Ignoring an unknown FR2 pump setting")
        name = None
    return name, valves


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-275
def open_valves(valves, states) -> int | None:
    """How many of ``valves`` are open; None while one has no known state."""
    values = [state.state if (state := states.get(valve)) else None for valve in valves]
    return values.count(STATE_ON) if all(value in (STATE_ON, STATE_OFF) for value in values) else None


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-274
def fr2_flow(name, count, total) -> Hc2PumpFlow:
    """The library's flow for the pump setting ``name`` with ``count`` of ``total`` valves open.

    The circuit curve depends on the open loops only, so the measured one serves any number of valves.
    """
    return hc2_circuit_flow(*SETTINGS[name], count, replace(OWNER_CIRCUIT, total_valves=total))


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
def fr2_diagram(name, count, total) -> dict[str, object]:
    """The library's points for the head [m] over flow [m³/h] diagram; no circuit curve without open valves."""
    setting = SETTINGS[name]
    circuit = replace(OWNER_CIRCUIT, total_valves=total)
    return {
        "pump_setting": name,
        "pump_curve": pump_curve(*setting),
        "circuit_curve": circuit_curve(count, circuit) if count else None,
        "head": fr2_flow(name, count, total).head if count else None,
        "readings": [(valves, flow, head) for valves, mode, level, flow, head in OWNER_READINGS if (mode, level) == setting],
    }


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def submitted_settings(user_input) -> dict[str, object]:
    """The FR2 options to store; a valve counts once."""
    values = {FR2_SETTING: user_input.get(FR2_SETTING), FR2_VALVES: list(dict.fromkeys(user_input.get(FR2_VALVES) or []))}
    return {key: value for key, value in values.items() if value}
