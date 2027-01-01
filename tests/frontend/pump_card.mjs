// FR2 diagram of the Circuit 2 tab. Usage: node pump_card.mjs <genesis-wp-pump-card.js>
// DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

globalThis.window = globalThis;
globalThis.HTMLElement = class { attachShadow() { this.shadowRoot = {innerHTML: ''}; return this.shadowRoot; } };
const {GenesisWpPumpCard: Card, zeroAxis, until} = await import(pathToFileURL(process.argv[2]).href);

assert.deepEqual(zeroAxis(1.8, 5), {high: 2, ticks: [0, 0.5, 1, 1.5, 2]});
assert.deepEqual(zeroAxis(6.8, 5).ticks, [0, 2, 4, 6, 8]);
assert.deepEqual(zeroAxis(2, 10).ticks.slice(0, 3), [0, 0.2, 0.4]);
assert.deepEqual(until([[0, 1], [4, 3]], 2), [[0, 1], [2, 2]]);
assert.deepEqual(until([[0, 1], [1, 3]], 2), [[0, 1], [1, 3]]);

const attributes = {register: 'derived_hc2_flow', unit_of_measurement: 'L/min', origin: 'estimated', pump_setting: 'constant_pressure_i',
  pump_curve: [[0, 1.5], [3.1, 1.5]], circuit_curve: [[0, 0], [0.5, 0.5], [1, 2]], head: 1.5, open_valves: 9, valves: 11, readings: [[11, 0.9, 1.45], [1, 0.05, 1.45]]};
const draw = (state, changes = {}, panel_language = 'en') => {
  const card = new Card();
  card.setConfig({entity: 'sensor.flow', panel_language});
  card.hass = {language: 'en', states: state === undefined ? {} : {'sensor.flow': {state, attributes: {...attributes, ...changes}}}};
  return card.shadowRoot.innerHTML;
};
const chart = html => html.match(/<svg class="chart"[^]*?<\/svg>/)?.[0] ?? '';
const count = (html, kind) => chart(html).split(`class="${kind}"`).length - 1;

// Width 400, height 240: plot corners (48, 14) and (386, 198); flow to 2 m³/h, head to 2 m. By hand:
// 15 L/min is 0.9 m³/h, x = 48 + 0.45 * 338 = 200.1; 1.5 m, y = 198 - 0.75 * 184 = 60.
const html = draw('15');
assert.match(chart(html), /<circle class="now" cx="200.1" cy="60"/);
assert.match(chart(html), /<polyline class="pump"[^>]*points="48,60 386,60"/);
assert.match(chart(html), /<polyline class="circuit"[^>]*points="48,198 132.5,152 217,14"/);
assert.deepEqual([...chart(html).matchAll(/data-reading="(\d+)"/g)].map(m => m[1]), ['11', '1']);
assert.match(html, /≈ 0\.90 m³\/h.*≈ 1\.5 m<.*\(0\.15 bar\).*9 of 11 valves open/);
assert.match(html, /Pump: Constant pressure \(floor heating symbol\), I</);
assert.match(html, /Pipes with 9 open valves/);
for (const axis of ['flow [m³/h]', 'head [m]']) assert.ok(chart(html).includes(axis), axis);
assert.ok(chart(draw('0.9', {unit_of_measurement: 'm³/h'})).includes('cx="200.1"'), 'another display unit');

const german = draw('15', {}, 'de');
for (const text of ['Pumpe FR2', '9 von 11 Ventilen offen', 'Volumenstrom [m³/h]', 'Förderhöhe [m]', 'Konstantdruck (Symbol Fussbodenheizung), I']) assert.ok(german.includes(text), text);

// Pump off: the circuit curve stays, without an operating point.
const off = draw('0');
assert.match(off, /Pump off/);
assert.deepEqual([count(off, 'pump'), count(off, 'circuit'), count(off, 'now')], [1, 1, 0]);
// No open valve or an unknown one: the pump line, the reason and nothing else.
for (const reason_code of ['no_open_valves', 'input_unavailable']) {
  const missing = draw('unknown', {circuit_curve: null, head: null, open_valves: reason_code === 'no_open_valves' ? 0 : null, reason_code});
  assert.deepEqual([count(missing, 'pump'), count(missing, 'circuit'), count(missing, 'now')], [1, 0, 0]);
  assert.match(missing, /No flow value<\/b><span>[^<]+</);
  assert.doesNotMatch(missing, /NaN|undefined|null/);
}
// No valves selected: all are assumed open.
assert.match(draw('15', {open_valves: null}), /11 open valves assumed/);
assert.doesNotMatch(draw(undefined), /NaN|undefined|class="chart"/);
console.log('ok');
console.log('HARNESS-COMPLETE');
