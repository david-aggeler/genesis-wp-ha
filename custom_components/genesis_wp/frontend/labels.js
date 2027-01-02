// DHF-REQ: genesis-wp-ha/requirement-21
// Short labels by register, shared by the sidebar panel and the device card's diagram layout.
// The section or drawing gives the context, so a label names only the quantity.
// English is the fallback for every language.
const LABELS = {
  en: {
    input_1: 'Mode', input_5: 'Speed', input_7: 'Discharge', input_8: 'Condenser in',
    input_9: 'Condenser out', input_10: 'From ground', input_11: 'To ground', input_12: 'Circuit 1 supply',
    input_13: 'Outdoor', input_15: 'Top', input_16: 'Lower', input_17: 'Weighted', input_18: 'Circuit 1 target',
    input_39: 'Cond. pump', input_40: 'Circuit 2 supply', input_41: 'Tank', input_43: 'Mixer signal',
    input_44: 'Brine pump', input_45: 'Hot gas', input_47: 'Valve', input_48: 'Run hours',
    input_54: 'Compressor', input_61: 'Gear', input_67: 'Heater step', input_68: 'Charge target',
    input_92: 'Mix valve', input_94: 'Mix valve', input_103: 'Return', input_104: 'Tank',
    input_105: 'Tank return', input_106: 'Supply', input_117: 'Return', input_118: 'Supply',
    input_119: 'Supply', input_120: 'Return', input_122: 'Bubble point', input_124: 'Dew point',
    input_125: 'Superheat', input_126: 'Subcooling', input_127: 'Low pressure', input_128: 'High pressure',
    input_129: 'Liquid line', input_130: 'Suction gas', input_147: 'Circuit 2 target', input_157: 'Heat output',
    input_158: 'Compressor power in', input_315: 'Expansion valve', input_319: 'Inverter', input_413: 'KSM fan test',
    input_4: 'Gears available', input_30: 'Heating demand', input_60: 'Blocked',
    dinput_86: 'Oil boost', dinput_199: 'Compressor on', dinput_210: 'Condenser pump on', dinput_218: 'Brine pump on',
    dinput_224: 'Stopping', dinput_225: 'OK to start', dinput_246: "Can't speed up",
    holding_3: 'Max supply', holding_4: 'Min supply', holding_5: 'Room target', coil_9: 'Heating on',
    holding_107: 'Min supply', holding_108: 'Max supply', coil_11: 'Circuit 2 on',
    coil_33: 'Passive cooling', holding_302: 'Floor supply target', holding_303: 'Minimum outdoor', holding_298: 'Circuit 2 mode',
    coil_37: 'Outdoor-dependent cooling', coil_38: 'Cooling starts brine pump', dinput_245: 'Passive cooling runs', input_36: 'Season integral',
    derived_hc2_return: 'HC2 return', derived_hc2_flow: 'HC2 flow', derived_hc2_room_set_point: 'Room target', derived_condenser_flow: 'Cond. flow', derived_brine_flow: 'Brine flow',
    derived_brine_temperature_difference: 'Difference', derived_ground_heat: 'Heat from ground', derived_metered_power: 'Power in, external meter',
  },
  de: {
    input_1: 'Betriebsart', input_5: 'Drehzahl', input_7: 'Heissgas', input_8: 'Kondensator ein',
    input_9: 'Kondensator aus', input_10: 'Von Erdsonde', input_11: 'Zur Erdsonde', input_12: 'Vorlauf Kreis 1',
    input_13: 'Aussen', input_15: 'Oben', input_16: 'Unten', input_17: 'Gewichtet', input_18: 'Soll Kreis 1',
    input_39: 'Kond.-Pumpe', input_40: 'Vorlauf Kreis 2', input_41: 'Speicher', input_43: 'Mischer-Stellsignal',
    input_44: 'Solepumpe', input_45: 'Heissgas-Vorlauf', input_47: 'Umschaltventil', input_48: 'Laufzeit',
    input_54: 'Verdichter', input_61: 'Stufe', input_67: 'Heizstab-Stufe', input_68: 'Ladesoll',
    input_92: 'Mischventil', input_94: 'Mischventil', input_103: 'R\u00fccklauf', input_104: 'Speicher',
    input_105: 'Speicher-R\u00fccklauf', input_106: 'Vorlauf', input_117: 'R\u00fccklauf', input_118: 'Vorlauf',
    input_119: 'Vorlauf', input_120: 'R\u00fccklauf', input_122: 'Siedepunkt', input_124: 'Taupunkt',
    input_125: '\u00dcberhitzung', input_126: 'Unterk\u00fchlung', input_127: 'Niederdruck', input_128: 'Hochdruck',
    input_129: 'Fl\u00fcssigkeitsleitung', input_130: 'Sauggas', input_147: 'Soll Kreis 2', input_157: 'Heizleistung',
    input_158: 'Leistungsaufnahme Verdichter', input_315: 'Expansionsventil', input_319: 'Inverter', input_413: 'KSM-L\u00fcftertest',
    input_4: 'Verf\u00fcgbare Stufen', input_30: 'W\u00e4rmebedarf', input_60: 'Gesperrt',
    dinput_86: '\u00d6lanhebung', dinput_199: 'Verdichter ein', dinput_210: 'Kondensatorpumpe ein', dinput_218: 'Solepumpe ein',
    dinput_224: 'Stoppt', dinput_225: 'Startbereit', dinput_246: 'Kann nicht hochfahren',
    holding_3: 'Max. Vorlauf', holding_4: 'Min. Vorlauf', holding_5: 'Raum-Soll', coil_9: 'Heizen ein',
    holding_107: 'Min. Vorlauf', holding_108: 'Max. Vorlauf', coil_11: 'Kreis 2 ein',
    coil_33: 'Passivk\u00fchlung', holding_302: 'Soll Bodenvorlauf', holding_303: 'Minimum Aussen', holding_298: 'Betriebsart Kreis 2',
    coil_37: 'Aussentemperaturabh\u00e4ngige K\u00fchlung', coil_38: 'K\u00fchlung startet Solepumpe', dinput_245: 'Passivk\u00fchlung l\u00e4uft', input_36: 'Saisonintegral',
    // DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-212
    derived_hc2_return: 'HK2 R\u00fccklauf', derived_hc2_flow: 'HK2 Fluss', derived_hc2_room_set_point: 'Raum-Soll', derived_condenser_flow: 'Kond.-Fluss', derived_brine_flow: 'Sole-Fluss',
    derived_brine_temperature_difference: 'Differenz', derived_ground_heat: 'W\u00e4rme aus Erdsonde', derived_metered_power: 'Leistung laut externem Z\u00e4hler',
  },
};

// DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-212
export function language(hass, override) {
  if (override === 'en' || override === 'de') return override;
  const lang = hass?.locale?.language || hass?.language || 'en';
  return LABELS[lang] ? lang : (LABELS[lang.split('-')[0]] ? lang.split('-')[0] : 'en');
}

// The short label of a register, or the entity name without its device prefix and without a
// trailing "Temperature" when the register has none.
export function shortLabel(hass, register, friendlyName, deviceName, override) {
  const short = LABELS[language(hass, override)][register] ?? LABELS.en[register];
  if (short) return short;
  let name = (friendlyName || '').trim();
  if (deviceName && name.startsWith(deviceName + ' ')) name = name.slice(deviceName.length + 1).trim();
  // Never strip a label to nothing: a name that is only "Temperature" after the prefix keeps it.
  return name.replace(/\s+Temperature$/, '').trim() || name;
}

// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-228 genesis-wp-ha/ac-246 genesis-wp-ha/ac-247
// Entity translations of genesis_wp and Home Assistant's binary states per language, for a panel
// language other than Home Assistant's (issue-43, issue-48). Loaded once per language over the
// frontend/get_translations websocket call. A failed call leaves its texts out.
const translations = {};
function loadTranslations(hass, lang, onLoad) {
  let entry = translations[lang];
  if (!entry && typeof hass?.callWS !== 'function') return null;
  if (!entry) {
    entry = translations[lang] = {resources: null, listeners: new Set()};
    const load = async (category, integration) => {
      try {
        const result = await hass.callWS({type: 'frontend/get_translations', language: lang, category, integration: [integration]});
        return result?.resources;
      } catch (error) {
        console.warn('Cannot load translations', lang, category, integration, error);
        return {};
      }
    };
    Promise.all([load('entity', 'genesis_wp'), load('entity_component', 'binary_sensor')]).then(parts => {
      entry.resources = Object.assign({}, ...parts);
      for (const listener of entry.listeners) listener();
      entry.listeners.clear();
    });
  }
  if (!entry.resources && onLoad) entry.listeners.add(onLoad);
  return entry.resources;
}

// Entity names and units are in the server's language; states are in the user's language.
const serverLanguage = hass => hass?.config?.language || language(hass);

// Loads what the texts below need; onLoad runs once for each language that arrives later.
export function ensureTranslations(hass, override, onLoad) {
  const lang = language(hass, override), server = serverLanguage(hass);
  if (lang !== language(hass) || lang !== server) loadTranslations(hass, lang, onLoad);
  if (lang !== server) loadTranslations(hass, server, onLoad);
}

function entityResource(hass, id, field, lang) {
  const key = hass.entities?.[id]?.translation_key;
  return key ? loadTranslations(hass, lang)?.[`component.genesis_wp.entity.${id.split('.')[0]}.${key}.${field}`] : undefined;
}

// Home Assistant strips the device name from an entity name, whatever its case.
function comparableName(name, deviceName) {
  const text = (name || '').trim().toLowerCase(), prefix = (deviceName || '').trim().toLowerCase();
  return prefix && text.startsWith(prefix) ? text.slice(prefix.length).replace(/^[ :-]+/, '') || text : text;
}

// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-244 genesis-wp-ha/ac-245
// The entity's name in the effective language, or undefined to use Home Assistant's: the same
// language, not translated, not loaded, or renamed by the user. The registry's display data does not
// mark a renamed entity, so its name is compared with the integration's name in the server language.
export function translatedName(hass, id, state, deviceName, override) {
  const lang = language(hass, override), server = serverLanguage(hass);
  if (lang === server) return undefined;
  const wanted = entityResource(hass, id, 'name', lang), original = entityResource(hass, id, 'name', server);
  if (!wanted || !original) return undefined;
  const current = hass.entities[id].name ?? state?.attributes.friendly_name;
  return comparableName(current, deviceName) === comparableName(original, deviceName) ? wanted : undefined;
}

// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-246
// The displayed value of a state that is neither an enum nor missing.
export function stateText(hass, id, state, override) {
  const lang = language(hass, override), server = serverLanguage(hass);
  const {device_class: deviceClass, unit_of_measurement: unit} = state.attributes;
  if (lang !== language(hass) && id.startsWith('binary_sensor.')) {
    const label = loadTranslations(hass, lang)?.[
      `component.binary_sensor.entity_component.${deviceClass || '_'}.state.${state.state}`];
    if (label) return label;
  }
  let text;
  // Home Assistant's formatter applies the entity's display precision and unit (issue-21: a derived
  // flow shows 9.8 L/min, not its raw state); without it, the raw state and unit.
  try { text = hass.formatEntityState?.(state); } catch { /* raw fallback */ }
  if (typeof text !== 'string' || !text) text = [state.state, unit].filter(Boolean).join(' ');
  if (unit && lang !== server && text.endsWith(unit) && entityResource(hass, id, 'unit_of_measurement', server) === unit) {
    const wanted = entityResource(hass, id, 'unit_of_measurement', lang);
    if (wanted) text = text.slice(0, -unit.length) + wanted;
  }
  return estimateMark(state) + text;
}

const MISSING = {
  en: {unknown: 'Unknown', unavailable: 'Unavailable'},
  de: {unknown: 'Unbekannt', unavailable: 'Nicht verfügbar'},
};
// The word for a missing value: Home Assistant's own in its language.
export function missingText(hass, state, override) {
  const lang = language(hass, override);
  if (lang !== language(hass)) return MISSING[lang][state];
  return hass.localize?.(`state.default.${state}`) || state;
}

// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217 genesis-wp-ha/ac-228
// Use the entity's Home Assistant translations for live and historical values; with a panel
// language override that differs from Home Assistant's, the translations of that language.
export function enumLabel(hass, entity, value = entity?.state, override) {
  if (entity?.attributes.options?.includes(value)) {
    const lang = language(hass, override);
    if (override && lang !== language(hass)) {
      const id = entity.entity_id || '';
      const key = hass.entities?.[id]?.translation_key;
      const label = key && loadTranslations(hass, lang)?.[
        `component.genesis_wp.entity.${id.split('.')[0]}.${key}.state.${value}`];
      if (label) return label;
    }
    try {
      const label = hass.formatEntityState?.({...entity, state:value}, value);
      if (typeof label === 'string' && label && label !== value) return label;
    } catch (error) {
      console.warn('Cannot format enum state', entity.entity_id, error);
    }
  }
  return missingText(hass, 'unknown', override);
}

// DHF-REQ: genesis-wp-ha/requirement-37
// Mega, Inverter and older recorder samples use spaced demand text.
export function demandKey(value) {
  return value?.toLowerCase().replaceAll(' ', '_');
}

// DHF-REQ: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-238
// Texts for the library's reason codes (genesis_wp.provenance.REASONS), shown in place of a missing value.
const REASONS = {
  en: {
    not_read: 'Not read', not_fitted: 'Not fitted', not_used: 'Not used', disabled_by_setting: 'Off in the settings',
    not_installed: 'Not installed', warming_up: 'Warming up', conditions_not_met: 'Not in this operating state',
    input_unavailable: 'Input value missing', not_configured: 'Not configured', not_calibrated: 'Not calibrated',
    calibration_mismatch: 'Calibration outdated', no_completed_run: 'No completed run yet',
    no_completed_discharge: 'No completed discharge yet', not_modeled: 'No model for this setting',
    no_open_valves: 'No floor heating valve is open',
    no_valid_reading: 'No valid reading',
  },
  de: {
    not_read: 'Nicht gelesen', not_fitted: 'Nicht vorhanden', not_used: 'Nicht verwendet',
    disabled_by_setting: 'In den Einstellungen aus', not_installed: 'Nicht installiert', warming_up: 'Sammelt noch Daten',
    conditions_not_met: 'Nicht in diesem Betriebszustand', input_unavailable: 'Eingangswert fehlt',
    not_configured: 'Nicht konfiguriert', not_calibrated: 'Nicht kalibriert', calibration_mismatch: 'Kalibrierung veraltet',
    no_completed_run: 'Noch kein abgeschlossener Lauf', no_completed_discharge: 'Noch keine abgeschlossene Entladung',
    not_modeled: 'Kein Modell für diese Einstellung',
    no_open_valves: 'Kein Ventil der Fussbodenheizung offen',
    no_valid_reading: 'Kein gültiger Messwert',
  },
};
// DHF-REQ: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-237
// What each estimated or computed value is based on, by register.
const BASIS = {
  en: {
    derived_condenser_flow: 'Estimated from the heat output, the condenser temperatures and the pump speed.',
    derived_brine_flow: 'Estimated from the heat taken from the ground, the brine temperatures and the pump speed.',
    derived_hc2_flow: 'Estimated from the setting of pump FR2 and the open floor heating valves.',
    derived_hc2_return: 'Estimated from the supply temperature, the heat balance of the buffer tank and the configured circuit flow.',
    derived_brine_temperature_difference: 'Temperature from the ground minus temperature to the ground while the brine pump runs.',
    derived_ground_heat: 'Heat output minus compressor power while the compressor runs. At least this much: heat the compressor loses to the room is not included.',
    derived_metered_power: 'Electricity of the whole heat pump from the external meter, including circulation pumps and controls, minus the sensor to subtract if one is set.',
    derived_heat_to_rooms: 'Estimated from the condenser heat and the change of the buffer tank temperature.',
    derived_heat_to_rooms_today: 'Estimated heat to the rooms, added up since midnight.',
    derived_heat_produced_today: 'Heat output reported by the controller, added up since midnight.',
    derived_hc2_room_set_point: 'Estimated from the circuit 2 heating curve and the set point given at calibration.',
    derived_starts_today: 'Compressor starts counted since midnight.',
    derived_hot_water_starts_today: 'Compressor starts for hot water counted since midnight.',
    derived_short_heating_runs_today: 'Short heating runs counted since midnight.',
    derived_running_hours_today: 'Compressor running time since midnight, including the run in progress.',
    derived_heating_run_minimum: 'Shortest heating run completed today.',
    derived_heating_run_mean: 'Mean length of the heating runs completed today.',
    derived_heating_run_maximum: 'Longest heating run completed today.',
    derived_last_run_length: 'Length of the last compressor run completed today.',
    derived_last_discharge_restart_margin: 'Temperature at the restart after the last buffer discharge minus the circuit 2 target.',
    derived_median_restart_margin_today: 'Median restart margin of the buffer discharges completed today.',
    derived_buffer_judgement: "From today's buffer discharges and the configured reference offset.",
    derived_curve_gap: 'Buffer charge target minus circuit 2 target.',
  },
  de: {
    derived_condenser_flow: 'Geschätzt aus Heizleistung, Kondensatortemperaturen und Pumpendrehzahl.',
    derived_brine_flow: 'Geschätzt aus der Entzugsleistung, den Soletemperaturen und der Pumpendrehzahl.',
    derived_hc2_flow: 'Geschätzt aus der Einstellung der Pumpe FR2 und den offenen Ventilen der Fussbodenheizung.',
    derived_hc2_return: 'Geschätzt aus Vorlauftemperatur, Wärmebilanz des Pufferspeichers und konfiguriertem Durchfluss des Kreises.',
    derived_brine_temperature_difference: 'Temperatur von der Erdsonde minus Temperatur zur Erdsonde, solange die Solepumpe läuft.',
    derived_ground_heat: 'Heizleistung minus Verdichterleistung, solange der Verdichter läuft. Mindestens so viel: Wärme, die der Verdichter an den Raum verliert, ist nicht enthalten.',
    derived_metered_power: 'Strom der ganzen Wärmepumpe laut externem Zähler, mit Umwälzpumpen und Regelung, abzüglich des abzuziehenden Sensors, falls gesetzt.',
    derived_heat_to_rooms: 'Geschätzt aus der Kondensatorwärme und der Änderung der Speichertemperatur.',
    derived_heat_to_rooms_today: 'Geschätzte Wärme an die Räume, seit Mitternacht aufsummiert.',
    derived_heat_produced_today: 'Vom Regler gemeldete Heizleistung, seit Mitternacht aufsummiert.',
    derived_hc2_room_set_point: 'Geschätzt aus der Heizkurve von Kreis 2 und dem bei der Kalibrierung angegebenen Sollwert.',
    derived_starts_today: 'Verdichterstarts, seit Mitternacht gezählt.',
    derived_hot_water_starts_today: 'Verdichterstarts für Warmwasser, seit Mitternacht gezählt.',
    derived_short_heating_runs_today: 'Kurze Heizläufe, seit Mitternacht gezählt.',
    derived_running_hours_today: 'Laufzeit des Verdichters seit Mitternacht, einschliesslich des aktuellen Laufs.',
    derived_heating_run_minimum: 'Kürzester heute abgeschlossener Heizlauf.',
    derived_heating_run_mean: 'Mittlere Dauer der heute abgeschlossenen Heizläufe.',
    derived_heating_run_maximum: 'Längster heute abgeschlossener Heizlauf.',
    derived_last_run_length: 'Dauer des letzten heute abgeschlossenen Verdichterlaufs.',
    derived_last_discharge_restart_margin: 'Temperatur beim Neustart nach der letzten Speicherentladung minus Soll Kreis 2.',
    derived_median_restart_margin_today: 'Median der Reserve beim Neustart über die heute abgeschlossenen Speicherentladungen.',
    derived_buffer_judgement: 'Aus den heutigen Speicherentladungen und dem konfigurierten Referenz-Offset.',
    derived_curve_gap: 'Ladesoll des Speichers minus Soll Kreis 2.',
  },
};

// The translated reason a value is missing, or undefined when the entity declares none.
export function reasonText(hass, entity, override) {
  const code = entity?.attributes?.reason_code;
  if (!code) return undefined;
  const text = REASONS[language(hass, override)][code] ?? REASONS.en[code];
  if (!text) console.warn('No text for reason code', code);
  return text;
}

// What an estimated or computed value is based on, or undefined for any other origin.
export function basisText(hass, entity, override) {
  const {origin, register} = entity?.attributes || {};
  if (origin !== 'estimated' && origin !== 'computed') return undefined;
  return BASIS[language(hass, override)][register] ?? BASIS.en[register];
}

// DHF-REQ: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-236 genesis-wp-ha/ac-241
// The mark before a numeric value the library declares as estimated.
export function estimateMark(entity) {
  const value = String(entity?.state ?? '');
  return entity?.attributes?.origin === 'estimated' && value.trim() && Number.isFinite(Number(value)) ? '≈ ' : '';
}
