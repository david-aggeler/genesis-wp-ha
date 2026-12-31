import {germanEnums} from './enums.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const fixture = JSON.parse(readFileSync(0, 'utf8'));
const elements = new Map([['hui-view', class {}]]);
globalThis.window = globalThis;
globalThis.customElements = {get: name => elements.get(name), define: (name, value) => elements.set(name, value)};
const events = [];
globalThis.HTMLElement = class {
  attachShadow() {
    const card = this;
    let markup = '';
    this.shadowRoot = {
      set innerHTML(value) {
        markup = value;
        this.activeElement = null;
        this.output = {innerHTML: value.match(/<output>(.*?)<\/output>/s)?.[1] ?? '',
          set textContent(text) { this.innerHTML = text; }};
      },
      get innerHTML() { return markup; },
      addEventListener: (name, fn) => { card[name] = fn; },
      querySelector: () => card.shadowRoot.output,
      querySelectorAll: selector => renderedLinks(markup, card.shadowRoot)
        .filter(node => node.hasAttribute(selector.slice(1, -1))),
    };
  }
  dispatchEvent(event) { events.push(event); }
};

const url = pathToFileURL(process.argv[2]);
const {GenesisWpOverview} = await import(url);
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-147
// The panel defines the element; the module offers no dashboard card.
assert.deepEqual([...elements.keys()], ['hui-view']);
assert.equal(globalThis.customCards, undefined);
const card = new GenesisWpOverview();
assert.throws(() => card.setConfig({entry: fixture.entry, title: 'Daily overview'}));
card.setConfig({entry: fixture.entry, panel_language: 'profile'});
const bands = await import(new URL('overview-bands.js', url));
for (const [name, expected] of Object.entries(fixture.bands)) assert.deepEqual(bands[name], expected);

const byRegister = Object.fromEntries(Object.entries(fixture.states).map(
  ([id, {attributes}]) => [attributes.register, id],
));
const setState = (key, state, attributes = {}) => {
  const id = byRegister[key];
  assert.ok(id, key);
  Object.assign(fixture.states[id].attributes, attributes);
  fixture.states[id].state = String(state);
};
for (const [key, value] of Object.entries({
  starts_today: 6, hot_water_starts_today: 2, short_heating_runs_today: 1,
  heating_run_minimum: 8, heating_run_mean: 45, heating_run_maximum: 140,
  running_hours_today: 7.5, heat_produced_today: 24, heat_to_rooms_today: 18.5,
  median_restart_margin_today: 1.2, buffer_judgement: 'keep', curve_gap: 2,
})) setState(`derived_${key}`, value);
setState('derived_heat_to_rooms_today', 18.5, {coverage: 80});
setState('derived_buffer_judgement', 'keep');
for (const [stat, unit, band] of [
  ['minimum', 'min', 'very_short'], ['mean', 'min', 'warning'], ['maximum', 'min', 'good'],
]) fixture.states[byRegister[`derived_heating_run_${stat}`]].attributes = {
  register: `derived_heating_run_${stat}`, unit_of_measurement: unit, band,
};

const german = germanEnums(fixture);
const requests = [];
let historyScenario = 'normal';
let now = Date.parse('2026-01-15T12:00:00Z');
Date.now = () => now;
const timers = new Map();
let timerId = 0;
globalThis.setInterval = (callback, delay) => {
  assert.equal(delay, 60_000);
  timers.set(++timerId, callback);
  return timerId;
};
globalThis.clearInterval = id => { timers.delete(id); };
const englishState = ({state}) => ({
  utility_block:'Utility block', normal:'Normal', comfort:'Comfort', maximum:'Maximum', hot_water:'Hot water',
  keep:'Keep', lower:'Lower', raise:'Raise',
})[state] ?? state;
const hass = {
  formatEntityState: englishState,
  ...fixture,
  locale: {language: 'en-GB'},
  config: {time_zone: 'UTC'},
  localize: key => ({'state.default.unavailable': 'Unavailable locally', 'state.default.unknown': 'Unknown locally'})[key],
  callService() { assert.fail('Unexpected service call'); },
  async callWS(message) {
    requests.push(message);
    if (historyScenario === 'empty') return {};
    if (historyScenario === 'stalled-numeric' && message.entity_ids.includes(byRegister.input_41)) {
      return new Promise(() => {});
    }
    if (historyScenario === 'total-error'
      || (historyScenario === 'mode-error' && message.entity_ids.includes(byRegister.input_1))
      || (historyScenario === 'numeric-error' && message.entity_ids.includes(byRegister.input_41))) {
      throw new Error('Recorder request failed');
    }
    const start = Date.parse(message.start_time) / 1000;
    const rows = pairs => pairs.map(([minute, s, unit]) => ({
      s: String(s), lu: start + minute * 60,
      ...(unit ? {a: {unit_of_measurement: unit}} : {}),
    }));
    const entity = (key, pairs) => [byRegister[key], rows(pairs)];
    const openRun = Date.parse(message.end_time) > Date.parse('2026-01-15T12:00:00Z')
      ? [[(Date.parse('2026-01-15T11:58:00Z') / 1000 - start) / 60, 'on']] : [];
    return Object.fromEntries([
      entity('dinput_199', [[0, 'off'], [10, 'on'], [15, 'off'], [20, 'on'], [40, 'off'],
        [50, 'on'], [140, 'off'], [150, 'on'], [190, 'off'], ...openRun]),
      entity('input_1', historyScenario === 'legacy' ? [[0, 'Heat'], [20, 'Hot water'], [50, 'heat'], [150, 'hot_water']] : [[0, historyScenario === 'defrost' ? 'defrost' : 'heat'], [150 + 0.2 / 60, 'hot_water']]),
      entity('dinput_209', [[0, 'off'], [5, 'on'], [80, 'off']]),
      entity('input_82', [[0, 'normal'], [270, 'utility_block'], [330, 'normal']]),
      entity('input_41', [[0, 30, '°C'], [15, 84.2, '°F']]),
      entity('input_12', [[0, 33], [15, 34]]),
      entity('input_147', [[0, 32], [15, 31]]),
      entity('input_68', [[0, 35], [15, 36]]),
      entity('input_30', [[0, -4], [15, 2]]),
      entity('derived_heat_to_rooms', [
        ...Array.from({length: 1440}, (_, i) => i % 2 ? [i, 3000, 'W'] : [i, 2, 'kW']),
        [1439.5, 3000, 'mW'],
      ]),
    ].filter(([id]) => message.entity_ids.includes(id)).flatMap(([id, samples]) => {
      const measurements = ['dinput_209', 'input_41', 'input_12', 'input_147', 'input_68', 'derived_heat_to_rooms', 'input_30'];
      if (measurements.some(key => byRegister[key] === id)) {
        if (historyScenario === 'missing-lanes') return [];
        if (historyScenario === 'invalid-lanes') return [[id, rows([[0, 'unavailable'], [10, 'unknown']])]];
      }
      if (id !== byRegister.dinput_199 || ['normal', 'legacy', 'defrost', 'mode-error', 'numeric-error',
        'missing-lanes', 'invalid-lanes', 'stalled-numeric'].includes(historyScenario)) return [[id, samples]];
      if (historyScenario === 'late-off') return [entity('dinput_199', [[360, 'off']])];
      if (historyScenario === 'off') return [entity('dinput_199', [[0, 'off']])];
      if (historyScenario === 'invalid') return [entity('dinput_199', [[0, 'unknown'], [10, 'unavailable']])];
      if (historyScenario === 'mixed') return [entity('dinput_199', [[0, 'off'], [360, 'unavailable'],
        [720, 'off'], [1080, 'unknown']])];
      return [];
    }));
  },
};
card.isConnected = true;
card.connectedCallback?.();
card.hass = hass;
await new Promise(resolve => setImmediate(resolve));
const html = () => card.shadowRoot.innerHTML;
assert.match(html(), /<h2>Compressor and buffer overview<\/h2>/);
assert.doesNotMatch(html(), /<(input|button|ha-slider)\b/);
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-198
for (const [state, label] of [
  ['utility_block', 'Utility block'], ['normal', 'Normal'], ['comfort', 'Comfort'],
  ['maximum', 'Maximum'], ['unavailable', 'Unavailable locally'], ['unknown', 'Unknown locally'],
  ['1', 'Unknown locally'],
]) {
  setState('input_82', state);
  card.hass = hass;
  const header = html().match(/<header[^>]*>(.*?)<\/header>/s)?.[1];
  assert.ok(header?.includes(label), state);
  assert.equal(header.includes('#d4a14d'), state === 'utility_block');
}
hass.formatEntityState = ({state}) => state === 'utility_block' ? 'Localized block' : state;
setState('input_82', 'utility_block');
card.hass = hass;
assert.match(html(), /<header[^>]*>.*?Localized block.*?<\/header>/s);
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
const localized = {...hass, ...german.hass};
card.hass = localized;
assert.match(html(), /<title>EVU-Sperre<\/title>/);
assert.match(html(), /<title>Warmwasser · 40\.0 min<\/title>/);
assert.match(html(), /Smart Grid · EVU-Sperre/);
assert.doesNotMatch(html().replace(/data-link="[^"]*"/g, ''), /Hot water|Passive cooling|Utility block/);
hass.formatEntityState = englishState;
setState('input_82', 'normal');
card.hass = hass;

function tile(title) {
  const section = [...html().matchAll(/<section class="tile"[^>]*><h3>([^<]+)<\/h3>(.*?)<\/section>/gs)]
    .find(([, heading]) => heading === title);
  assert.ok(section, title);
  return section[2];
}

function row(section, label) {
  const metric = [...tile(section).matchAll(/(<div class="metric"[^>]*>)<span>([^<]+)<\/span>(.*?)<\/div>/gs)]
    .find(([, , heading]) => heading === label);
  assert.ok(metric, `${section}: ${label}`);
  const [, attributes, , content] = metric;
  const [, style, value] = content.match(/<strong([^>]*)>([^<]*)<\/strong>/);
  return {
    value,
    color: style.match(/style="color:([^"]+)"/)?.[1],
    neutral: style.includes('class="unavailable"'),
    caption: content.match(/class="caption">([^<]+)/)?.[1],
    attributes,
  };
}

function display(section, label, value, color, caption, neutral = false) {
  const {attributes, ...reading} = row(section, label);
  assert.deepEqual(reading, {value, color, caption, neutral}, `${section}: ${label}`);
}

// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-148
display('Starts today', 'Total', '6');
display('Starts today', 'Hot water', '2');
display('Short heating runs', 'Today', '1', '#d46161');
display('Heating run length', 'Minimum', '8 min', '#e07f52', 'very short');
display('Heating run length', 'Heating run mean', '45 min', '#d4a14d', 'warning');
display('Heating run length', 'Maximum', '140 min', '#5fb88a', 'good');
display('Running hours', 'Today', '7.5 h');
setState('derived_heating_run_minimum', 60, {band: 'acceptable'});
card.hass = hass;
display('Heating run length', 'Minimum', '60 min', '#a8b86a', 'acceptable');
setState('derived_heating_run_minimum', 300, {unit_of_measurement: 's', band: 'short_cycle'});
setState('derived_running_hours_today', 450, {unit_of_measurement: 'min'});
card.hass = hass;
display('Heating run length', 'Minimum', '5 min', '#d46161', 'short cycle');
display('Running hours', 'Today', '7.5 h');

// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-149
setState('derived_heat_produced_today', 24_000, {unit_of_measurement: 'Wh'});
card.hass = hass;
display('Heat today', 'Produced', '24.0 kWh');
display('Heat today', 'To the rooms', '18.5 kWh');
display('Heat today', 'Coverage', '80 %');
display('Buffer', 'Median restart margin', '1.2 K');
display('Buffer', 'Reference', '2.0 K');
display('Buffer', 'Judgement', '• Keep', '#5fb88a');
display('Buffer', 'Curve gap', '2.0 K');
for (const [judgement, marker, color] of [['lower', '↓ Lower', '#d4a14d'], ['raise', '↑ Raise', '#d46161']]) {
  setState('derived_buffer_judgement', judgement);
  card.hass = hass;
  display('Buffer', 'Judgement', marker, color);
}
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-150
setState('derived_heating_run_mean', 'unavailable');
setState('derived_buffer_judgement', 'unknown');
card.hass = hass;
display('Heating run length', 'Heating run mean', 'Unavailable locally', undefined, undefined, true);
display('Buffer', 'Judgement', 'Unknown locally', undefined, undefined, true);
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-151
const segments = [...html().matchAll(/<rect[^>]*class="run"[^>]*x="([^"]+)"[^>]*width="([^"]+)"[^>]*fill="([^"]+)"/g)];
assert.equal(segments.length, 4);
assert.deepEqual(segments.map(match => match[3]), ['#d46161', '#d4a14d', '#5fb88a', 'currentColor']);
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
assert.match(html(), /<title>Hot water · 40\.0 min<\/title>/);
const timeAxis = html().match(/viewBox="0 0 (\d+) \d+"/);
assert.ok(timeAxis);
const width = Number(timeAxis[1]);
for (const [i, [start, duration]] of [[10, 5], [20, 20], [50, 90], [150, 40]].entries()) {
  assert.ok(Math.abs(Number(segments[i][1]) / width - start / 1440) < 0.00001);
  assert.ok(Math.abs(Number(segments[i][2]) / width - duration / 1440) < 0.00001);
}
const lanes = new Map([...html().matchAll(/<svg data-lane viewBox="0 0 (\d+) (\d+)"[^>]*aria-label="([^"]+)"[^>]*>(.*?)<\/svg>/gs)]
  .map(([, w, height, name, traces]) => [name, {width: Number(w), height: Number(height), traces}]));
assert.deepEqual([...lanes.keys()], ['Compressor', 'FR2', 'Buffer [°C]', 'Heat to the rooms [kW]', 'Calculated heating demand [–]', 'Utility block']);
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-199
const blocks = [...lanes.get('Utility block').traces.matchAll(/<rect[^>]*x="([^"]+)"[^>]*width="([^"]+)"/g)];
assert.equal(blocks.length, 1);
assert.ok(Math.abs(Number(blocks[0][1]) / width - 270 / 1440) < 0.00001);
assert.ok(Math.abs(Number(blocks[0][2]) / width - 60 / 1440) < 0.00001);
for (const lane of lanes.values()) assert.equal(lane.width, width);
function paths(name) {
  return [...lanes.get(name).traces.matchAll(/<path[^>]*d="([^"]+)"/g)].map(([, path]) => path);
}
assert.deepEqual(paths('FR2'), ['M0.000,20H2.917V4H46.667V20H840.000']);
assert.deepEqual(paths('Buffer [°C]'), [
  'M0.000,58.86H8.750V68.00H840.000',
  'M0.000,31.43H8.750V22.29H840.000',
  'M0.000,40.57H8.750V49.71H840.000',
  'M0.000,13.14H8.750V4.00H840.000',
]);
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-261
assert.deepEqual(paths('Calculated heating demand [–]'), ['M0.000,52.00H8.750V4.00H840.000']);
assert.match(lanes.get('Calculated heating demand [–]').traces, /<line class="zero" x1="0" x2="840" y1="20.00" y2="20.00"\/>/);
const [heat] = paths('Heat to the rooms [kW]');
assert.match(heat, /^M0\.000,20\.00H0\.583V4\.00H1\.167V20\.00/);
assert.match(heat, /H839\.708V51\.95H840\.000$/);
assert.equal((heat.match(/V/g) ?? []).length, 1440);
const axis = html().match(/<div class="axis">(.*?)<\/div>/s)?.[1];
assert.deepEqual([...axis.matchAll(/--tick:(\d+)%">([^<]+)/g)].map(([, x, label]) => [Number(x), label]), [
  [0, '12:00'], [25, '18:00'], [50, '00:00'], [75, '06:00'], [100, '12:00'],
]);
const legend = html().match(/<div class="legend">(.*?)<\/div>/s)?.[1];
assert.deepEqual([...legend.matchAll(/aria-hidden="true">●<\/span> ([^<]+)/g)].map(match => match[1]), [
  'short cycle', 'very short', 'short', 'acceptable', 'good', 'Hot water / unscored', 'Utility block',
]);
const bounds = {left: 20, width: 1440};
const lane = {getBoundingClientRect: () => bounds};
card.pointermove({clientX: bounds.left + 15, target: {closest: selector => selector === '[data-lane]' ? lane : null}});
const hoverMarkup = () => card.shadowRoot.output.innerHTML;
const hover = () => hoverMarkup().replace(/<[^>]+>/g, '');
assert.equal(hover(), '12:15 · Compressor off · FR2 on · T31 buffer 29.0 °C · T33 supply 34.0 °C · Circuit 2 set point 31.0 °C · Charge set point 36.0 °C · Heat to the rooms 3.0 kW · Calculated heating demand 2.0 · Smart Grid Normal');

// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-152
function renderedLinks(markup, root) {
  return [...markup.matchAll(/<(?:section|div|path|rect|span)\b([^>]* data-entity="[^"]+"[^>]*)>/g)].map(([tag, attrs]) => {
    const attributes = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)]
      .map(([, name, value]) => [name, value]));
    const node = {
      tag,
      dataset: {entity: attributes['data-entity'], link: attributes['data-link']},
      getAttribute: name => attributes[name] ?? null,
      hasAttribute: name => Object.hasOwn(attributes, name),
      closest: selector => selector === '[data-entity]' ? node : null,
      focus: () => { root.activeElement = node; },
    };
    return node;
  });
}
const links = renderedLinks(html(), card.shadowRoot);
const starts = links.find(node => node.tag === row('Starts today', 'Total').attributes);
const fr2 = links.find(node => node.tag.startsWith('<path') && node.dataset.entity === byRegister.dinput_209);
assert.ok(starts);
assert.ok(fr2);
for (const [key, name] of [
  ['dinput_209', 'FR2'], ['input_41', 'T31 buffer'], ['input_12', 'T33 supply'],
  ['input_147', 'Circuit 2 set point'], ['input_68', 'Charge set point'],
  ['derived_heat_to_rooms', 'Heat to the rooms'], ['input_30', 'Calculated heating demand'],
]) {
  const trace = links.find(node => node.tag.startsWith('<path') && node.dataset.entity === byRegister[key]);
  assert.equal(trace?.getAttribute('aria-label'), name);
}
const readoutKeys = ['dinput_199', 'dinput_209', 'input_41', 'input_12', 'input_147', 'input_68',
  'derived_heat_to_rooms', 'input_30', 'input_82'];
const hoverLinks = renderedLinks(hoverMarkup(), card.shadowRoot);
assert.deepEqual(hoverLinks.map(node => node.dataset.entity), readoutKeys.map(key => byRegister[key]));
const readoutStart = events.length;
for (const target of hoverLinks) card.click({target});
assert.deepEqual(events.splice(readoutStart).map(({type, detail}) => [type, detail.entityId]),
  readoutKeys.map(key => ['hass-more-info', byRegister[key]]));
for (const target of [starts, fr2]) card.click({target});
assert.deepEqual(events.map(({type, detail}) => [type, detail.entityId]),
  [['hass-more-info', byRegister.derived_starts_today], ['hass-more-info', byRegister.dinput_209]]);
fr2.focus();
const originalHover = hover();
setState('derived_starts_today', 7);
card.hass = hass;
assert.equal(card.shadowRoot.activeElement?.dataset.entity, byRegister.dinput_209);
assert.equal(hover(), originalHover);
const beforeRefresh = requests.length;
assert.equal(timers.size, 1);
async function refreshHistory() {
  now += 60_000;
  for (const refresh of timers.values()) refresh();
  await new Promise(resolve => setImmediate(resolve));
}
await refreshHistory();
assert.ok(requests.length > beforeRefresh);
assert.equal(Math.max(...requests.map(request => Date.parse(request.end_time))), now);
assert.ok(hover().startsWith('12:16'));
assert.match(html(), /<title>Hot water · 3\.0 min<\/title>/);
await refreshHistory();
assert.match(html(), /<title>Hot water · 4\.0 min<\/title>/);
assert.equal(card.shadowRoot.activeElement?.dataset.entity, byRegister.dinput_209);
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-151
function compressorLane() {
  return html().match(/<h3>(?:Compressor|Verdichter)(?:<[^/][^>]*>[^<]*<\/span>)?<\/h3>\s*<svg\b[^>]*aria-label="(?:Compressor|Verdichter)">[\s\S]*?<\/svg>/)[0];
}
for (const scenario of ['omitted', 'empty', 'off', 'invalid']) {
  historyScenario = scenario;
  await refreshHistory();
  assert.doesNotMatch(compressorLane(), /class="run"/, scenario);
  assert.equal(compressorLane().includes('Unavailable locally'), scenario !== 'off', scenario);
  if (scenario !== 'empty') assert.match(html(), /aria-label="FR2">\s*<path[^>]+ d="M/);
}

historyScenario = 'mixed';
await refreshHistory();
assert.doesNotMatch(compressorLane(), /class="run"/);
function compressorGaps() {
  return [...compressorLane().matchAll(/<rect class="gap" x="([^"]+)" width="([^"]+)"[^>]*>\s*<title>([^<]+)<\/title>/g)]
    .map(([, x, w, label]) => [Number(x), Number(w), label]);
}
assert.deepEqual(compressorGaps(), [
  [width / 4, width / 4, 'Unavailable locally'], [width * 3 / 4, width / 4, 'Unknown locally'],
]);

const historyRegressions = [
  ['late-off', () => {
    assert.deepEqual(compressorGaps(), [[0, width / 4, 'Unavailable locally']]);
    assert.doesNotMatch(compressorLane(), /class="run"/);
  }],
  ['defrost', () => {
    assert.match(compressorLane(), /fill="#d46161"[^>]*>\s*<title>Short cycle · 5\.0 min<\/title>/i);
  }],
  ['mode-error', () => {
    assert.match(compressorLane(), /Unavailable locally/);
    assert.match(html(), /aria-label="Buffer \[°C\]">\s*<path[^>]+ d="M/);
    assert.match(html(), /aria-label="Heat to the rooms \[kW\]">\s*<path[^>]+ d="M/);
  }],
  ['numeric-error', () => {
    assert.match(compressorLane(), /class="run"/);
    assert.match(html(), /aria-label="FR2">\s*<path[^>]+ d="M/);
    assert.match(html(), /<h3>Buffer \[°C\].*?Unavailable locally/);
    assert.match(html(), /<h3>Heat to the rooms \[kW\].*?Unavailable locally/);
  }],
  ...['missing-lanes', 'invalid-lanes'].map(scenario => [scenario, () => {
    assert.deepEqual([...html().matchAll(/<h3>([^<]+)<span class="lane-status">Unavailable locally<\/span><\/h3>/g)]
      .map(([, title]) => title), ['FR2', 'Buffer [°C]', 'Heat to the rooms [kW]', 'Calculated heating demand [–]']);
    assert.match(compressorLane(), /class="run"/);
  }]),
  ['total-error', () => {
    assert.match(html(), /Recorder history unavailable/);
    assert.doesNotMatch(html(), /Last 24 hours|class="run"|data-lane/);
  }],
];
const failures = [];
for (const [scenario, verify] of historyRegressions) {
  if (scenario === 'total-error') {
    historyScenario = 'normal';
    await refreshHistory();
    assert.match(compressorLane(), /class="run"/);
    now += 3 * 60 * 60_000;
  }
  historyScenario = scenario;
  await refreshHistory();
  try {
    verify();
  } catch (error) {
    failures.push(new Error(scenario, {cause: error}));
  }
}
assert.deepEqual(failures.map(error => [error.message, error.cause.message.slice(0, 250)]), []);
historyScenario = 'normal';
await refreshHistory();

// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-151
// A Recorder request that never settles cannot hide the other group or block later refreshes.
now += 3 * 60 * 60_000;
historyScenario = 'stalled-numeric';
const beforeStall = requests.length;
await refreshHistory();
assert.equal(requests.length, beforeStall + 2);
await refreshHistory();
assert.equal(requests.length, beforeStall + 4, 'a stalled request must not block the next refresh');
assert.match(compressorLane(), /class="run"/);
assert.match(html(), /<h3>Buffer \[°C\].*?Unavailable locally/);
assert.match(html(), /<h3>Heat to the rooms \[kW\].*?Unavailable locally/);
historyScenario = 'normal';
await refreshHistory();
assert.equal(requests.length, beforeStall + 6);
assert.match(html(), /aria-label="Buffer \[°C\]">\s*<path[^>]+ d="M/);
assert.doesNotMatch(html(), /<h3>Buffer \[°C\].*?Unavailable locally/);

// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-152
const tileLinks = renderedLinks(html(), card.shadowRoot);
const startsTile = tileLinks.find(node => node.tag.startsWith('<section')
  && node.dataset.entity === byRegister.derived_starts_today);
assert.ok(startsTile, 'Starts today tile opens more-info from its padding');
const hotWater = tileLinks.find(node => node.tag === row('Starts today', 'Hot water').attributes);
assert.ok(hotWater);
const firstTileEvent = events.length;
card.click({target: startsTile});
card.click({target: {closest: selector => startsTile.closest(selector)}});
card.click({target: hotWater});
assert.deepEqual(events.slice(firstTileEvent).map(({type, detail}) => [type, detail.entityId]), [
  ['hass-more-info', byRegister.derived_starts_today],
  ['hass-more-info', byRegister.derived_starts_today],
  ['hass-more-info', byRegister.derived_hot_water_starts_today],
]);
for (const key of ['short_heating_runs_today', 'heating_run_mean', 'running_hours_today',
  'heat_produced_today', 'median_restart_margin_today']) {
  const id = byRegister[`derived_${key}`];
  const section = tileLinks.find(node => node.tag.startsWith('<section') && node.dataset.entity === id);
  assert.ok(section, `${key} tile opens more-info from its padding`);
  const before = events.length;
  card.click({target: section});
  card.click({target: {closest: selector => section.closest(selector)}});
  assert.deepEqual(events.slice(before).map(({type, detail}) => [type, detail.entityId]),
    [['hass-more-info', id], ['hass-more-info', id]]);
}
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
historyScenario = 'legacy';
card.hass = localized;
await refreshHistory();
for (const duration of [20, 40]) {
  assert.ok(compressorLane().includes(`<title>Warmwasser · ${duration}.0 min</title>`));
}
for (const missing of [false, true]) {
  const states = structuredClone(localized.states);
  if (missing) delete states[byRegister.input_1];
  else delete states[byRegister.input_1].attributes.options;
  card.hass = {...localized, states};
  await refreshHistory();
  display('Starts heute', 'Warmwasser', '2');
  assert.match(html(), /Warmwasser \/ nicht bewertet/);
}
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-248
{
  const {TEXTS} = await import(new URL('texts.js', url));
  const judgements = {
    en: {keep: 'Keep', lower: 'Lower', raise: 'Raise'},
    de: {keep: 'Beibehalten', lower: 'Senken', raise: 'Anheben'},
  };
  // Text nodes and labels of every view: all judgements, all bands, and the history messages.
  // panel: Home Assistant stays English and the panel's language control is set to German.
  const catalog = JSON.parse(readFileSync(new URL('../../custom_components/genesis_wp/translations/de.json', import.meta.url))).entity.sensor;
  const resources = Object.fromEntries(Object.entries(catalog).flatMap(([key, {state = {}}]) =>
    Object.entries(state).map(([value, label]) => [`component.genesis_wp.entity.sensor.${key}.state.${value}`, label])));
  const views = async (lang, panel = false) => {
    const language = panel ? lang : 'profile';
    card.setConfig({entry: fixture.entry, panel_language: language});
    const seen = new Set();
    const collect = () => {
      for (const [, node, label] of `${html()}${hoverMarkup()}`.replace(/<style>[^]*?<\/style>/, '')
        .matchAll(/>([^<>]+)<|aria-label="([^"]+)"/g)) {
        const text = (node ?? label).trim();
        if (text) seen.add(text);
      }
    };
    const base = {...(lang === 'de' && !panel ? localized : hass)};
    if (panel) {
      base.callWS = async message => message.type === 'frontend/get_translations'
        ? {resources: message.category === 'entity' ? resources : {}} : hass.callWS(message);
      card.hass = base;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    const states = structuredClone(base.states);
    const set = (key, state, attributes) => {
      states[byRegister[key]].state = String(state);
      Object.assign(states[byRegister[key]].attributes, attributes);
    };
    const format = base.formatEntityState;
    base.formatEntityState = entity => judgements[panel ? 'en' : lang][entity.state] ?? format(entity);
    for (const [judgement, minimum, mean] of [['keep', 'good', 'good'], ['lower', 'short', 'acceptable'],
      ['raise', 'very_short', 'warning'], ['keep', 'short_cycle', 'bad'], ['keep', 'acceptable', 'good']]) {
      set('derived_buffer_judgement', judgement);
      set('derived_heating_run_minimum', 5, {band: minimum});
      set('derived_heating_run_mean', 5, {band: mean});
      card.hass = {...base, states: structuredClone(states)};
      collect();
      assert.ok([...seen].some(text => text.endsWith(` ${judgements[lang][judgement]}`)), judgement);
    }
    for (const scenario of ['normal', 'mode-error', 'total-error']) {
      historyScenario = scenario;
      if (scenario === 'total-error') now += 3 * 60 * 60_000;
      await refreshHistory();
      for (const x of [15, 300]) {
        card.pointermove({clientX: bounds.left + x, target: {closest: selector => selector === '[data-lane]' ? lane : null}});
        collect();
      }
    }
    // Without the demand entity no run is scored.
    historyScenario = 'normal';
    const withoutDemand = {...states};
    delete withoutDemand[byRegister.input_1];
    card.hass = {...base, states: withoutDemand};
    await refreshHistory();
    collect();
    card.hass = {...base, states};
    // The loading and the no-entities message.
    const {entry} = fixture;
    historyScenario = 'normal';
    card.setConfig({entry: 'gone', panel_language: language});
    collect();
    card.setConfig({entry, panel_language: language});
    collect();
    await new Promise(resolve => setImmediate(resolve));
    return seen;
  };
  const english = await views('en');
  // Every English table text the card uses must be reached, so the German check below covers it.
  const own = Object.keys(TEXTS.de).slice(Object.keys(TEXTS.de).indexOf('Compressor and buffer overview'));
  const contains = (seen, text) => [...seen].some(node => node === text || node.split(/ · | \/ /).includes(text)
    || node.startsWith(`${text} `) || (['on', 'off', 'ein', 'aus'].includes(text) && node.endsWith(` ${text}`)));
  for (const text of own) assert.ok(contains(english, text), `not rendered in English: ${text}`);
  // Any other text on the English card is a number, a time, a state of Home Assistant or the same in German.
  const same = /^(FR2( on| off| Unavailable locally)?|Minimum|Maximum|[●·\d][^a-z]*|[-\d.,]+ ?(kWh|h|min|K|%|°C|kW)?|[•↓↑] (Keep|Lower|Raise)|Smart Grid.*|(Unknown|Unavailable) locally|Utility block|Normal|Hot water.*)$/;
  for (const node of english) assert.ok(same.test(node) || own.concat('Compressor').some(text => contains(new Set([node]), text)), `no German entry: ${node}`);
  for (const panel of [false, true]) {
    const germanTexts = await views('de', panel);
    for (const text of [...own, 'Compressor']) {
      const translated = TEXTS.de[text];
      assert.ok(translated, text);
      if (translated !== text) assert.ok(!contains(germanTexts, text), `English text in German: ${text}`);
      assert.ok(contains(germanTexts, translated), `missing German text: ${translated}`);
    }
    for (const marker of ['• Beibehalten', '↓ Senken', '↑ Anheben']) assert.ok(germanTexts.has(marker), marker);
    if (panel) for (const text of germanTexts) assert.doesNotMatch(text, /locally|Utility block|Unknown|Unavailable/);
  }
}
card.isConnected = false;
card.disconnectedCallback();
assert.equal(timers.size, 0);
assert.ok(requests.every(request => request.type === 'history/history_during_period'
  && Date.parse(request.end_time) - Date.parse(request.start_time) === 86_400_000));
assert.ok(requests.some(request => request.entity_ids.includes(byRegister.derived_heat_to_rooms)
  && request.no_attributes === false && request.minimal_response === false));
process.stdout.write('HARNESS-COMPLETE\n');
