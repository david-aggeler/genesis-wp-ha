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
    input_158: 'Power in', input_315: 'Expansion valve', input_319: 'Inverter', input_413: 'KSM fan test',
    input_4: 'Gears available', input_30: 'Heating demand', input_60: 'Blocked',
    dinput_86: 'Oil boost', dinput_199: 'Compressor on', dinput_210: 'Condenser pump on', dinput_218: 'Brine pump on',
    dinput_224: 'Stopping', dinput_225: 'OK to start', dinput_246: "Can't speed up",
    holding_3: 'Max supply', holding_4: 'Min supply', holding_5: 'Room target', coil_9: 'Heating on',
    holding_107: 'Min supply', holding_108: 'Max supply', coil_11: 'Circuit 2 on',
    coil_33: 'Passive cooling', holding_302: 'Passive target',
    derived_hc2_return: 'HC2 return', derived_condenser_flow: 'Cond. flow', derived_brine_flow: 'Brine flow',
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
    input_158: 'Leistungsaufnahme', input_315: 'Expansionsventil', input_319: 'Inverter', input_413: 'KSM-L\u00fcftertest',
    input_4: 'Verf\u00fcgbare Stufen', input_30: 'W\u00e4rmebedarf', input_60: 'Gesperrt',
    dinput_86: '\u00d6lanhebung', dinput_199: 'Verdichter ein', dinput_210: 'Kondensatorpumpe ein', dinput_218: 'Solepumpe ein',
    dinput_224: 'Stoppt', dinput_225: 'Startbereit', dinput_246: 'Kann nicht hochfahren',
    holding_3: 'Max. Vorlauf', holding_4: 'Min. Vorlauf', holding_5: 'Raum-Soll', coil_9: 'Heizen ein',
    holding_107: 'Min. Vorlauf', holding_108: 'Max. Vorlauf', coil_11: 'Kreis 2 ein',
    coil_33: 'Passivk\u00fchlung', holding_302: 'Passiv-Soll',
    // DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-212
    derived_hc2_return: 'HK2 R\u00fccklauf', derived_condenser_flow: 'Kond.-Fluss', derived_brine_flow: 'Sole-Fluss',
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

// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-228
// Entity translations of genesis_wp per language, for a panel language other than Home Assistant's
// (issue-43). Loaded once per language over the frontend/get_translations websocket call.
const translations = {};
export function loadTranslations(hass, lang, onLoad) {
  let entry = translations[lang];
  if (!entry && typeof hass?.callWS !== 'function') return null;
  if (!entry) {
    entry = translations[lang] = {resources: null, listeners: new Set()};
    const done = resources => {
      entry.resources = resources;
      for (const listener of entry.listeners) listener();
      entry.listeners.clear();
    };
    Promise.resolve(hass.callWS({type: 'frontend/get_translations', language: lang,
      category: 'entity', integration: ['genesis_wp']}))
      .then(result => done(result?.resources || {}))
      .catch(error => { console.warn('Cannot load genesis_wp translations', lang, error); done({}); });
  }
  if (!entry.resources && onLoad) entry.listeners.add(onLoad);
  return entry.resources;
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
  return hass.localize?.('state.default.unknown') || 'unknown';
}

// DHF-REQ: genesis-wp-ha/requirement-37
// Mega, Inverter and older recorder samples use spaced demand text.
export function demandKey(value) {
  return value?.toLowerCase().replaceAll(' ', '_');
}
