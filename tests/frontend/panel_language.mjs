// The panel's text in a language other than Home Assistant's.
// Usage: node panel_language.mjs <genesis-wp-panel.js> <loaded|failed|german_server> < fixture
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const hass = JSON.parse(readFileSync(0, 'utf8'));
const scenario = process.argv[3];
globalThis.window = globalThis;
globalThis.HTMLElement = class { attachShadow() { this.shadowRoot = {innerHTML:'', addEventListener() {}, querySelector: () => null, querySelectorAll: () => []}; return this.shadowRoot; } };
const elements = new Map([['hui-view', class {}]]);
globalThis.customElements = {get: k => elements.get(k), define: (k, v) => elements.set(k, v)};
globalThis.localStorage = {getItem: k => k === 'genesis_wp.panel_language' ? (scenario === 'german_server' ? 'en' : 'de') : null, setItem() {}};
await import(pathToFileURL(process.argv[2]));

const catalogs = Object.fromEntries(['en', 'de'].map(lang => [lang, JSON.parse(readFileSync(new URL(
  `../../custom_components/genesis_wp/translations/${lang}.json`, import.meta.url))).entity]));
const BINARY = {en: {_: ['On', 'Off'], problem: ['Problem', 'OK']}, de: {_: ['Ein', 'Aus'], problem: ['Problem', 'OK']}};
// Resources as Home Assistant's frontend/get_translations returns them.
function resources({language, category}) {
  const out = {};
  if (category === 'entity_component') {
    for (const [cls, [on, off]] of Object.entries(BINARY[language])) {
      out[`component.binary_sensor.entity_component.${cls}.state.on`] = on;
      out[`component.binary_sensor.entity_component.${cls}.state.off`] = off;
    }
    return out;
  }
  for (const [platform, keys] of Object.entries(catalogs[language])) for (const [key, {state, ...fields}] of Object.entries(keys)) {
    for (const [field, text] of Object.entries(fields)) out[`component.genesis_wp.entity.${platform}.${key}.${field}`] = text;
    for (const [value, text] of Object.entries(state || {})) out[`component.genesis_wp.entity.${platform}.${key}.state.${value}`] = text;
  }
  return out;
}
const byRegister = r => Object.keys(hass.states).find(id => hass.states[id].attributes.register === r);
const catalogEntry = (lang, id) => catalogs[lang][id.split('.')[0]]?.[hass.entities[id].translation_key];
const server = scenario === 'german_server' ? 'de' : 'en';
const running = byRegister('derived_running_hours_today'), renamed = byRegister('derived_curve_gap');
const runs = byRegister('derived_short_heating_runs_today');
for (const id of [running, renamed, runs]) assert.ok(id);
hass.states[runs].state = '3';
const switchedOn = byRegister('dinput_199');
hass.states[switchedOn].state = 'on';
if (server === 'de') for (const id of Object.keys(hass.states)) {
  const entry = catalogEntry('de', id);
  const name = hass.entities[id].name = entry.name;
  const {attributes} = hass.states[id];
  attributes.friendly_name = `${hass.devices[hass.entities[id].device_id].name} ${name}`;
  if (entry.unit_of_measurement) attributes.unit_of_measurement = entry.unit_of_measurement;
}
hass.entities[renamed].name = 'Mein Abstand';
const renamedTitle = `${hass.devices[hass.entities[renamed].device_id].name} Mein Abstand`;
hass.states[renamed].attributes.friendly_name = renamedTitle;

const calls = [];
const words = server === 'de' ? {on: 'Ein', off: 'Aus'} : {on: 'On', off: 'Off'};
Object.assign(hass, {
  language: server, locale: {language: server}, config: {language: server},
  localize: key => ({'state.default.unknown': 'Unknown', 'state.default.unavailable': 'Unavailable'})[key],
  formatEntityState: s => words[s.state] ?? [s.state, s.attributes.unit_of_measurement].filter(Boolean).join(' '),
  callWS(message) {
    if (message.type !== 'frontend/get_translations') return Promise.resolve([]);
    calls.push(message);
    return scenario === 'failed' ? Promise.reject(new Error('denied')) : Promise.resolve({resources: resources(message)});
  },
});

const panel = new (customElements.get('genesis-wp-panel'))();
const {GenesisWpDeviceCard} = await import(new URL('genesis-wp-device-card.js', pathToFileURL(process.argv[2])));
const diagram = new GenesisWpDeviceCard();
diagram.dataset = {diagram: 'internal_heat_pump', entry: hass.entry};
panel.shadowRoot.querySelectorAll = selector => selector === '[data-diagram]'
  && panel.shadowRoot.innerHTML.includes('data-diagram=') ? [diagram] : [];
const unescape = text => text.replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const SECTIONS = ['', ...Object.values(hass.devices).flatMap(d => d.identifiers).flatMap(([, id]) =>
  id.startsWith(hass.entry + '_') ? [id.slice(hass.entry.length + 1)] : [])];
// Every parameter row and drawing chip in every tab.
function rows() {
  return SECTIONS.flatMap(section => {
    panel.route = {path: '/genesis-wp/' + section};
    const out = panel.shadowRoot.innerHTML + (section === 'internal_heat_pump' ? diagram.shadowRoot.innerHTML : '');
    return [...out.matchAll(/<div class="(?:reading|chip)[^"]*"([^>]*)><span class="label">([^<]*)<\/span><span class="value">([^<]*)</g)]
      .map(([, attrs, label, value]) => ({section, id: attrs.match(/data-entity="([^"]+)"/)[1],
        title: unescape(attrs.match(/title="([^"]*)"/)[1].split('\n')[0]), label: unescape(label), value}));
  });
}
const warnings = [];
console.warn = (...args) => warnings.push(args.join(' '));
panel.hass = hass;
const homeAssistants = all => {
  for (const {id, title, label, value} of all) {
    assert.ok(label && value, id);
    assert.doesNotMatch(label + value + title, /component\.|undefined/);
    assert.equal(title, hass.states[id].attributes.friendly_name);
    if (id.startsWith('binary_sensor.') && words[hass.states[id].state]) assert.equal(value, words[hass.states[id].state], id);
    if (id === runs) assert.equal(value, '3 runs');
  }
  assert.ok(all.some(({id, label}) => id === running && label.endsWith('Running hours today')));
};
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-247
if (server === 'en') homeAssistants(rows());
await new Promise(r => setTimeout(r, 5));
const all = rows();
assert.ok(new Set(all.map(({id}) => id)).size > 100, 'most entities are listed');
assert.equal(calls.length, 4, 'one call per language and category');
if (scenario === 'failed') {
  homeAssistants(all);
  assert.equal(warnings.length, 4);
} else {
  const lang = server === 'en' ? 'de' : 'en';
  const binary = {de: {on: 'Ein', off: 'Aus'}, en: {on: 'On', off: 'Off'}}[lang];
  let states = 0;
  for (const {id, title, label, value} of all) {
    // DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-245
    if (id === renamed) { assert.deepEqual([label, title], ['Mein Abstand', renamedTitle]); continue; }
    // DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-244
    assert.equal(title, catalogEntry(lang, id).name, id);
    // DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-246
    const {state, attributes} = hass.states[id];
    if (id.startsWith('binary_sensor.') && ['on', 'off'].includes(state)) {
      assert.equal(value, BINARY[lang][attributes.device_class ?? '_']?.[state === 'on' ? 0 : 1] ?? words[state], id);
      if (value === binary[state]) states++;
    }
    if (lang === 'de') assert.doesNotMatch(value, /Unavailable|Unknown/, id);
  }
  assert.ok(states > 20);
  const row = id => all.find(r => r.id === id);
  assert.equal(row(running).label, lang === 'de' ? 'Laufzeit heute' : 'Running hours today');
  assert.equal(row(runs).value, lang === 'de' ? '3 Läufe' : '3 runs');
  assert.equal(row(switchedOn).value, binary.on);
  assert.ok(all.some(({id}) => id === renamed));
  assert.ok(all.some(r => r.section === 'internal_heat_pump' && r.id === byRegister('coil_33') && r.title === catalogEntry(lang, r.id).name));
}
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-250
{
  const points = Object.keys(hass.states).filter(id => /curve_y_coordinate_\d_mix_valve_1$|heat_curve_(y|x_coordinate)_\d$/.test(hass.entities[id].translation_key));
  assert.ok(points.length >= 14, points.length);
  const curves = Object.keys(hass.states).filter(id => Array.isArray(hass.states[id].attributes.curve));
  assert.ok(curves.length >= 1);
  const listed = all.filter(({section, id}) => ['heating_system', 'additional_heating_circuits'].includes(section) && points.includes(id));
  assert.deepEqual(listed, []);
}
console.log('HARNESS-COMPLETE');
