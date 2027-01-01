"""Settings of the circuit 2 pump FR2, which has no register (requirement-45).

The user selects the pump setting (mode and level) and the switches of the floor heating valves.
The library's pump model gives the flow for the setting and the number of open valves.
"""
import logging

from genesis_wp.hc2_pump import OWNER_CIRCUIT, Hc2PumpFlow, PumpLevel, PumpMode, hc2_circuit_flow
from homeassistant.const import STATE_OFF, STATE_ON

FR2_SETTING = "fr2_setting"
FR2_VALVES = "fr2_valves"  # switch entity IDs; on is open
FR2_OPTIONS = frozenset({FR2_SETTING, FR2_VALVES})
SETTINGS = {f"{mode.value}_{level.value}": (mode, level) for mode in PumpMode for level in PumpLevel}
TOTAL_VALVES = OWNER_CIRCUIT.total_valves

_LOGGER = logging.getLogger(__name__)


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-275
def stored_settings(options) -> tuple[str | None, list[str]]:
    """The pump setting and the valves in ``options``; no setting when they do not fit the model."""
    name, valves = options.get(FR2_SETTING), options.get(FR2_VALVES) or []
    if name is not None and (name not in SETTINGS or len(valves) not in (0, TOTAL_VALVES)):
        _LOGGER.warning("Ignoring invalid FR2 pump settings")
        name = None
    return name, valves


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273 genesis-wp-ha/ac-275
def open_valves(valves, states) -> int | None:
    """How many of ``valves`` are open; None while one has no known state."""
    values = [state.state if (state := states.get(valve)) else None for valve in valves]
    return values.count(STATE_ON) if all(value in (STATE_ON, STATE_OFF) for value in values) else None


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-273
def fr2_flow(name, count) -> Hc2PumpFlow:
    """The library's flow for the pump setting ``name`` with ``count`` open valves."""
    return hc2_circuit_flow(*SETTINGS[name], count)


# DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-274
def validate(user_input) -> tuple[dict[str, object], dict[str, str]]:
    """The FR2 options to store, and the errors per field."""
    values = {FR2_SETTING: user_input.get(FR2_SETTING), FR2_VALVES: list(dict.fromkeys(user_input.get(FR2_VALVES) or []))}
    if len(values[FR2_VALVES]) not in (0, TOTAL_VALVES):
        return {}, {FR2_VALVES: "fr2_valve_count"}
    return {key: value for key, value in values.items() if value}, {}
