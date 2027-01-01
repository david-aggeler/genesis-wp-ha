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
    'Cooling HX': 'Kühl-WT', 'either way': 'wechselnd', 'Heating circuit 1': 'Heizkreis 1',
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
    // FR2 diagram
    'Pump FR2': 'Pumpe FR2', 'Pump': 'Pumpe', 'Pump off': 'Pumpe aus', 'Now': 'Jetzt', 'No flow value': 'Kein Volumenstrom',
    'Proportional pressure (radiator symbol)': 'Proportionaldruck (Symbol Heizkörper)',
    'Constant pressure (floor heating symbol)': 'Konstantdruck (Symbol Fussbodenheizung)',
    'Constant curve (no symbol)': 'Konstante Kennlinie (kein Symbol)',
    '{n} of {m} valves open': '{n} von {m} Ventilen offen', '{n} open valves assumed': 'mit {n} offenen Ventilen gerechnet',
    'Pipes with {n} open valves': 'Leitungen bei {n} offenen Ventilen', 'Head over flow of pump FR2': 'Förderhöhe der Pumpe FR2 über dem Volumenstrom',
    'Read on the pump display in the house the model was measured in; the number is the open valves':
      'Am Pumpendisplay abgelesen, in dem Haus, in dem das Modell gemessen wurde; die Zahl sind die offenen Ventile',
    'flow [m³/h]': 'Volumenstrom [m³/h]', 'head [m]': 'Förderhöhe [m]',
    // Compressor and buffer overview
    'Compressor and buffer overview': 'Verdichter und Puffer im Überblick',
    'Starts today': 'Starts heute', 'Hot water': 'Warmwasser', 'Total': 'Gesamt', 'Short heating runs': 'Kurze Heizläufe', 'Today': 'Heute',
    'Heating run length': 'Heizlaufdauer', 'Heating run mean': 'Mittelwert', 'Running hours': 'Laufzeit',
    'Heat today': 'Wärme heute', 'Produced': 'Erzeugt', 'To the rooms': 'An die Räume', 'Coverage': 'Abdeckung',
    'Buffer': 'Puffer', 'Median restart margin': 'Mediane Neustartreserve', 'Reference': 'Referenz',
    'Judgement': 'Bewertung', 'Curve gap': 'Heizkurvenabstand',
    'good': 'gut', 'acceptable': 'akzeptabel', 'warning': 'Warnung', 'bad': 'schlecht', 'short': 'kurz',
    'very short': 'sehr kurz', 'short cycle': 'Takten', 'Unscored': 'Nicht bewertet', 'unscored': 'nicht bewertet',
    'Last 24 hours': 'Letzte 24 Stunden', 'Buffer [°C]': 'Puffer [°C]', 'Heat to the rooms': 'Wärme an die Räume',
    'Heat to the rooms [kW]': 'Wärme an die Räume [kW]', 'Calculated heating demand': 'Berechneter Heizbedarf',
    'Calculated heating demand [–]': 'Berechneter Heizbedarf [–]', 'T31 buffer': 'T31 Puffer', 'T33 supply': 'T33 Vorlauf',
    'Circuit 2 set point': 'Soll Kreis 2', 'Charge set point': 'Ladesoll', 'on': 'ein', 'off': 'aus',
    'Recorder history unavailable': 'Verlauf nicht verfügbar', 'Loading recorder history…': 'Verlauf wird geladen…',
    'No history entities available': 'Keine Entitäten mit Verlauf vorhanden',
    'Recorder history refresh failed': 'Verlauf konnte nicht aktualisiert werden',
  },
};

export function translate(lang, text) {
  return TEXTS[lang]?.[text] ?? text;
}

// The text elements of an SVG fragment, translated.
export function translateSvg(lang, svg) {
  return svg.replace(/(<text\b[^>]*>)([^<]+)(?=<\/text>)/g, (_, tag, text) => tag + translate(lang, text));
}
