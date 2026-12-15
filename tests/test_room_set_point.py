"""Read-only HC2 calibration against the loopback emulator."""

import logging

from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir

from custom_components.genesis_wp.const import DOMAIN, HC2_RETURN_DEFAULTS

from .helpers import setup_entry
from .test_options import setup_with_options

FIELD = "hc2_room_set_point"
REFERENCE = "hc2_room_set_point_reference"


def sensor(hass, entry):
    uid = f"{entry.entry_id}_derived_hc2_room_set_point"
    entity_id = er.async_get(hass).async_get_entity_id("sensor", DOMAIN, uid)
    assert entity_id
    return hass.states.get(entity_id)


async def calibrate(hass, entry, value):
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    assert flow["data_schema"].schema[FIELD].config["step"] == 0.5
    result = await hass.config_entries.options.async_configure(
        flow["flow_id"], {**HC2_RETURN_DEFAULTS, FIELD: value}
    )
    await hass.async_block_till_done()
    return result


def repairs(hass):
    return [issue.translation_key for (domain, _), issue in ir.async_get(hass).issues.items() if domain == DOMAIN]


# DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-209
async def test_display_calibration_survives_reload(hass, start_emulator):
    emu = await start_emulator()
    entry = await setup_entry(hass, emu)
    assert (await calibrate(hass, entry, 21.0))["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options[REFERENCE] == {
        "room_set_point": 21.0, "curve": [emu.heating.holding[i] for i in range(109, 116)]
    }
    for reload in (False, True):
        if reload:
            assert await hass.config_entries.async_reload(entry.entry_id)
            await hass.async_block_till_done()
        state = sensor(hass, entry)
        assert float(state.state) == 21.0
        assert state.attributes["unit_of_measurement"] == "°C"
        assert [state.attributes[k] for k in ("low", "high", "resolution", "reason")] == [20, 22, 1, None]
    emu.set_room_set_point_hc2(23.0)
    await hass.data[DOMAIN][entry.entry_id].async_refresh()
    assert float(sensor(hass, entry).state) == 23.0
    # A blank field on an unrelated save must keep the original calibration.
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(flow["flow_id"], HC2_RETURN_DEFAULTS.copy())
    await hass.async_block_till_done()
    assert entry.options[REFERENCE]["room_set_point"] == 21
    assert float(sensor(hass, entry).state) == 23.0
    assert emu.requests and not emu.writes


async def open_module_page(hass, entry):
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    page = await hass.config_entries.options.async_configure(
        flow["flow_id"], {**HC2_RETURN_DEFAULTS, FIELD: 21.0, "show_absent": True}
    )
    assert page["step_id"] == "absent_modules"
    return page["flow_id"]


# DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-209
async def test_module_page_saves_latest_curve(hass, start_emulator):
    emu = await start_emulator()
    entry = await setup_entry(hass, emu)
    flow_id = await open_module_page(hass, entry)
    emu.set_room_set_point_hc2(23.0)
    await hass.data[DOMAIN][entry.entry_id].async_refresh()
    curve = [emu.heating.holding[i] for i in range(109, 116)]
    result = await hass.config_entries.options.async_configure(flow_id, {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.options[REFERENCE] == {"room_set_point": 21.0, "curve": curve}
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert float(sensor(hass, entry).state) == 21.0
    assert not emu.writes


# DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-209
async def test_module_page_rejects_unread_curve(hass, start_emulator):
    emu = await start_emulator()
    entry = await setup_entry(hass, emu)
    await calibrate(hass, entry, 20.0)
    previous = entry.options[REFERENCE]
    flow_id = await open_module_page(hass, entry)
    emu.inject_fault("holding_registers", 109)
    await hass.data[DOMAIN][entry.entry_id].async_refresh()
    result = await hass.config_entries.options.async_configure(flow_id, {})
    assert result["type"] is FlowResultType.FORM and result["errors"]
    assert entry.options[REFERENCE] == previous
    assert not emu.writes


# DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-210
async def test_repair_until_in_sync_or_recalibrated(hass, start_emulator, caplog):
    emu = await start_emulator()
    entry = await setup_entry(hass, emu)
    assert sensor(hass, entry).state == "unknown"
    assert sensor(hass, entry).attributes["reason"].startswith("no reference")
    assert not repairs(hass)
    await calibrate(hass, entry, 21)
    coordinator = hass.data[DOMAIN][entry.entry_id]
    original = emu.heating.holding[109]
    for recalibrate in (False, True):
        emu.heating.holding[109] = original + 2
        caplog.clear()
        for _ in range(2):
            await coordinator.async_refresh()
            state = sensor(hass, entry)
            assert state.state == "unknown"
            assert "shift not uniform" in state.attributes["reason"]
            assert repairs(hass) == ["recalibrate_hc2_room_set_point"]
        assert sum(r.name == "genesis_wp.derived" and r.levelno == logging.WARNING
                   and "shift not uniform" in r.message for r in caplog.records) == 1
        assert not [r for r in caplog.records if r.name.startswith("custom_components.genesis_wp")
                    and r.levelno >= logging.WARNING]
        if recalibrate:
            await calibrate(hass, entry, 21.5)
            assert float(sensor(hass, entry).state) == 21.5
        else:
            emu.heating.holding[109] = original
            await coordinator.async_refresh()
            assert float(sensor(hass, entry).state) == 21
        assert not repairs(hass)
    assert not emu.writes


# DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-210
async def test_missing_curve_prevents_calibration(hass, start_emulator):
    emu = await start_emulator()
    entry = await setup_entry(hass, emu)
    await calibrate(hass, entry, 21)
    emu.inject_fault("holding_registers", 109)
    await hass.data[DOMAIN][entry.entry_id].async_refresh()
    state = sensor(hass, entry)
    assert state.state == "unknown"
    assert "missing or not finite" in state.attributes["reason"]
    assert not repairs(hass)
    result = await calibrate(hass, entry, 22)
    assert result["type"] is FlowResultType.FORM and result["errors"][FIELD]
    assert entry.options[REFERENCE]["room_set_point"] == 21
    assert not emu.writes


# DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-210
async def test_invalid_reference_ignored_once(hass, start_emulator, caplog):
    entry = await setup_with_options(hass, await start_emulator(), {REFERENCE: {"room_set_point": 21, "curve": []}})
    await hass.data[DOMAIN][entry.entry_id].async_refresh()
    assert sensor(hass, entry).state == "unknown"
    assert sensor(hass, entry).attributes["reason"].startswith("no reference")
    assert len([r for r in caplog.records if "HC2" in r.message and r.levelno == logging.WARNING]) == 1
