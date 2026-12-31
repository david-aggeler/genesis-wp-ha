// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-243 genesis-wp-ha/ac-248 genesis-wp-ha/ac-249
// Fixed texts of the drawing and the cards. The English text is the key, as in gettext; a text
// without an entry is the same in every language or stays English.
// Entity names, states and units never belong here: they come from the integration's translations.
export const TEXTS = {
  de: {
    // Process drawing
    'Hot water tank': 'Warmwasserspeicher', 'Charging valve': 'Umschaltventil', 'Hot gas loop': 'Heissgaskreis',
    'Surplus heat loop': 'Überschusswärmekreis', 'Cooling tank': 'Kältespeicher', 'Mix valve': 'Mischventil',
    'Supply valve': 'Vorlaufventil', 'Return valve': 'Rücklaufventil', 'Pool exchanger': 'Pool-Wärmetauscher',
    'Refrigerant safety module': 'Kältemittel-Sicherheitsmodul', 'Three-phase grid': 'Drehstromnetz',
    'Controller': 'Regler', 'Ground loop': 'Erdsonde', 'Evaporator': 'Verdampfer', 'Condenser': 'Kondensator',
    'Compressor': 'Verdichter', 'Condenser pump': 'Kondensatorpumpe', 'Expansion valve': 'Expansionsventil',
    'Cooling HX': 'Kühl-WT', 'either way': 'beide Richtungen', 'Heating circuit 1': 'Heizkreis 1',
    'Heating circuit 2': 'Heizkreis 2', 'Buffer tank': 'Pufferspeicher', 'Rooms (HC2)': 'Räume (HK2)',
    'solid: measured; faded chip: other section; dashed: calculated by the controller; ≈: estimated; faded: idle; gray: no sensor':
      'durchgezogen: gemessen; blasses Feld: anderer Bereich; gestrichelt: vom Regler berechnet; ≈: geschätzt; blass: inaktiv; grau: kein Sensor',
    'pipe color = measured temperature [°C]': 'Leitungsfarbe = gemessene Temperatur [°C]',
    'Temperature legend': 'Temperaturlegende', 'No enabled entities for this device': 'Keine aktivierten Entitäten für dieses Gerät',
    'Device not found': 'Gerät nicht gefunden',
    '{n} entities disabled — enable them in Settings → Entities': '{n} Entitäten deaktiviert — unter Einstellungen → Entitäten aktivieren',
    // Value lists of the standalone card
    'Operation': 'Betrieb', 'Plant': 'Anlage', 'Gears': 'Stufen', 'Versions': 'Versionen', 'Values': 'Werte',
    'Settings': 'Einstellungen',
    // Heating curve card
    'Heating curves': 'Heizkurven', 'heating curves': 'Heizkurven', 'No heating curve on': 'Keine Heizkurve bei',
    'unavailable': 'nicht verfügbar', 'outdoor': 'aussen', 'now': 'jetzt', 'set': 'Soll',
    'min supply': 'min. Vorlauf', 'max supply': 'max. Vorlauf', 'heating limit': 'Heizgrenze',
    'heating limit: no space heating above': 'Heizgrenze: kein Heizbetrieb über',
    'measured supply': 'gemessener Vorlauf', 'outdoor temperature [°C]': 'Aussentemperatur [°C]',
    'supply temperature [°C]': 'Vorlauftemperatur [°C]',
  },
};

export function translate(lang, text) {
  return TEXTS[lang]?.[text] ?? text;
}

// The text elements of an SVG fragment, translated.
export function translateSvg(lang, svg) {
  return svg.replace(/(<text\b[^>]*>)([^<]+)(?=<\/text>)/g, (_, tag, text) => tag + translate(lang, text));
}
