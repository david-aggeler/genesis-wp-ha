// The Settings tab's administrator part, against stubs of Home Assistant's options flow and registry.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
globalThis.HTMLElement = class {
  attachShadow() { this.shadowRoot = {innerHTML: '', fields: {}, listeners: {}, addEventListener(type, f) { this.listeners[type] = f; },
    querySelector(s) { return this.fields[s.match(/"(.+)"/)[1]]; }}; return this.shadowRoot; }
};
const {GenesisWpSettings} = await import(pathToFileURL(process.argv[2]));
console.warn = () => {};
const tick = () => new Promise(r => setTimeout(r, 0));
const OLD = 'sensor.plant_heat_to_the_rooms', NEW = 'sensor.plant_estimated_heat_to_the_rooms';
const DE = 'sensor.anlage_warme_an_die_raume_heute', DE_NEW = 'sensor.anlage_geschatzte_warme_an_die_raume_heute';
const select = {select: {options: ['automatic', 'installed'], translation_key: 'module'}};
const page = (flow_id, extra) => ({type: 'form', flow_id, step_id: 'init', errors: {}, data_schema: [
  {name: 'pool', default: 'automatic', selector: select},
  {name: 'show_absent', type: 'boolean', default: false},
  {name: 'buffer_volume', description: {suggested_value: 200}, selector: {number: {min: 0.01, step: 'any', unit_of_measurement: 'L'}}},
  {name: 'hc2_room_set_point', selector: {number: {step: 0.5, unit_of_measurement: '°C'}}}], ...extra});

function setup({admin = true, ids = [OLD], automatic = {}, replies = [], fail} = {}) {
  const calls = [];
  const el = new GenesisWpSettings();
  let flows = 0;
  const hass = {
    language: 'en', user: {is_admin: admin}, devices: {d: {identifiers: [['genesis_wp', 'e_internal_heat_pump']]}},
    states: Object.fromEntries(ids.map((id, i) => [id, {state: '1', attributes: {register: i % 2 ? 'derived_heat_to_rooms_today' : 'derived_heat_to_rooms'}}])),
    entities: Object.fromEntries(ids.map(id => [id, {device_id: 'd'}])),
    callService() { assert.fail('no service call'); },
    async callApi(method, path, body) {
      calls.push([method, path, body]);
      if (method === 'DELETE') return {};
      if (path.endsWith('/flow')) return page(`f${++flows}`);
      const reply = replies.shift();
      if (reply.status_code) throw reply;
      return reply;
    },
    async callWS(message) {
      calls.push([message.type, message]);
      if (message.type === 'frontend/get_translations') return {resources: message.category === 'options'
        ? {'component.genesis_wp.options.step.init.data.pool': message.language === 'de' ? 'Schwimmbad' : 'Pool',
           'component.genesis_wp.options.error.bad': 'Out of range'} : {}};
      if (message.type.endsWith('get_automatic_entity_ids')) return Object.fromEntries(message.entity_ids.map(id => [id, automatic[id] ?? id]));
      if (fail) throw new Error('taken');
      return {};
    },
  };
  el.setConfig({entry: 'e'});
  el.hass = hass;
  const root = el.shadowRoot;
  return {el, hass, calls, html: () => root.innerHTML, fields: root.fields, of: type => calls.filter(c => c[0] === type),
    click: action => root.listeners.click({target: {closest: () => ({dataset: {action}})}})};
}

// DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-265
{
  const t = setup({admin: false}); await tick();
  assert.deepEqual(t.calls, []);
  assert.doesNotMatch(t.html(), /<ha-card|data-action/);
}
// DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-266 genesis-wp-ha/ac-277
{
  const t = setup({replies: [page('f1', {errors: {buffer_volume: 'bad'}}), {type: 'form', flow_id: 'f1', step_id: 'absent_modules', errors: {},
    data_schema: [{name: 'pool', default: 'automatic', selector: select}]}, {type: 'create_entry'}]});
  await tick();
  assert.match(t.html(), /Pool<\/span><select data-field="pool"><option value="automatic" selected>/);
  assert.match(t.html(), /data-field="buffer_volume" min="0.01" step="any" value="200"></);
  assert.match(t.html(), /<span>buffer_volume \[L\]<\/span><input type="number"/, 'text, unit, input');
  t.el.hass = {...t.hass};
  assert.equal(t.of('POST').length, 1, 'a hass update opens no second flow');
  Object.assign(t.fields, {pool: {value: 'installed'}, show_absent: {checked: true}, buffer_volume: {value: '0'}, hc2_room_set_point: {value: ''}});
  t.click('save'); await tick();
  assert.deepEqual(t.of('POST')[1][2], {pool: 'installed', show_absent: true, buffer_volume: 0});
  assert.match(t.html(), /<span class="error">Out of range</);
  assert.match(t.html(), /role="status" class="error">Not saved/);
  t.click('save'); await tick();
  assert.doesNotMatch(t.html(), /buffer_volume/, 'the next page replaces the first');
  t.click('save'); await tick(); await tick();
  assert.match(t.html(), /role="status">Saved</);
  assert.equal(t.of('POST').at(-1)[2].handler, 'e');
  t.el.setConfig({entry: 'e', panel_language: 'de'}); await tick();
  assert.match(t.html(), /Schwimmbad/);
  assert.match(t.html(), />Speichern</);
  t.el.disconnectedCallback();
  assert.match(t.of('DELETE').at(-1)[1], /\/f2$/);
}
{
  const t = setup({replies: [{status_code: 400, body: {errors: {buffer_volume: 'Value 0 is too small'}}}, {status_code: 404}]}); await tick();
  Object.assign(t.fields, {pool: {value: 'installed'}, show_absent: {checked: false}, buffer_volume: {value: '0'}, hc2_room_set_point: {value: ''}});
  t.click('save'); await tick();
  assert.match(t.html(), /data-field="buffer_volume"[^]*?<span class="error">Value 0 is too small</);
  t.click('save'); await tick();
  assert.match(t.html(), /cannot be loaded.*data-action="retry"/);
  t.click('retry'); await tick();
  assert.match(t.html(), /data-field="pool"/);
}
// DHF-TEST: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-268
{
  const selector = {entity: {domain: ['sensor'], device_class: ['power'], exclude_entities: ['sensor.own']}};
  const form = page('f1', {errors: {power_meter_subtract: 'bad'}, data_schema: [{name: 'power_meter', selector, description: {suggested_value: 'sensor.gone'}}, {name: 'power_meter_subtract', selector}]});
  const t = setup({replies: [form, {type: 'create_entry'}]}); await tick();
  const sensor = (name, device_class = 'power') => ({state: '1', attributes: {device_class, friendly_name: name}});
  t.el.hass = {...t.hass, states: {...t.hass.states, 'sensor.b': sensor('Wash'), 'sensor.a': sensor('Meter'), 'sensor.c': sensor('Wash'),
    'sensor.own': sensor('Own'), 'sensor.t': sensor('Temperature', 'temperature'), 'switch.x': sensor('Switch')}};
  Object.assign(t.fields, {pool: {value: 'automatic'}, show_absent: {checked: false}, buffer_volume: {value: ''}, hc2_room_set_point: {value: ''}});
  t.click('save'); await tick();
  const options = name => [...t.html().split(`data-field="${name}"`)[1].split('</select>')[0].matchAll(/<option value="([^"]*)"( selected)?>([^<]*)/g)].map(m => [m[1], m[3], !!m[2]]);
  assert.deepEqual(options('power_meter'), [['', 'None', false], ['sensor.a', 'Meter', false], ['sensor.gone', 'sensor.gone', true], ['sensor.b', 'Wash (sensor.b)', false], ['sensor.c', 'Wash (sensor.c)', false]]);
  assert.equal(options('power_meter_subtract').length, 4);
  Object.assign(t.fields, {power_meter: {value: 'sensor.a'}, power_meter_subtract: {value: ''}});
  t.click('save'); await tick();
  assert.deepEqual(t.of('POST')[2][2], {power_meter: 'sensor.a'}, 'an empty choice is left out');
}
// DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-267
{
  const own = 'sensor.my_heat';
  const t = setup({ids: [OLD, DE, own], automatic: {[OLD]: NEW, [DE]: DE_NEW, [own]: NEW + '_2'}}); await tick();
  assert.match(t.html(), new RegExp(`${OLD}<br>→ ${NEW}<`));
  assert.match(t.html(), new RegExp(`${DE}<br>→ ${DE_NEW}<`));
  assert.ok(!t.html().includes(own), 'a chosen ID is left alone');
  assert.match(t.html(), /Keeps the history. Dashboards, automations and scripts/);
  const renames = () => t.of('config/entity_registry/update').map(([, m]) => [m.entity_id, m.new_entity_id]);
  t.click('ids');
  assert.match(t.html(), /Rename 2 IDs now/);
  t.click('cancel'); assert.doesNotMatch(t.html(), /data-action="confirm"/);
  assert.deepEqual(renames(), []);
  t.click('ids'); t.click('confirm'); await tick();
  assert.deepEqual(renames(), [[OLD, NEW], [DE, DE_NEW]]);
  assert.match(t.html(), new RegExp(`Updated[^<]*</p><ul><li>${OLD}<br>→ ${NEW}<`));
  assert.doesNotMatch(t.html(), /data-action="ids"/);

  const failing = setup({automatic: {[OLD]: NEW}, fail: true}); await tick();
  failing.click('ids'); failing.click('confirm'); await tick();
  assert.match(failing.html(), new RegExp(`class="error">Not renamed: ${OLD}<`));
  assert.match(failing.html(), /data-action="ids"/);

  const current = setup({ids: [NEW]}); await tick();
  assert.match(current.html(), /All IDs are up to date\./);
  assert.doesNotMatch(current.html(), /data-action="ids"/);
}
// DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
{
  const t = setup({replies: [{type: 'create_entry'}]}), names = ['constant_pressure_i', 'constant_curve_i'];
  const pump = [
    {name: 'fr2_setting', selector: {select: {options: names, translation_key: 'fr2_setting'}}, description: {suggested_value: 'constant_pressure_i'}},
    {name: 'fr2_valves', selector: {entity: {domain: ['switch'], multiple: true}}, description: {suggested_value: []}}];
  await tick();
  Object.assign(t.el._texts.en, Object.fromEntries(['Constant pressure, I', 'Constant curve, I'].map((text, i) => [`component.genesis_wp.selector.fr2_setting.options.${names[i]}`, text])));
  const states = (attributes, valves = {}) => {
    t.hass.states = {'sensor.r': {state: '1', attributes: {register: 'derived_hc2_return', ...attributes}}, 'light.x': {state: 'on', attributes: {}},
      'switch.g': {state: 'on', attributes: {friendly_name: 'Valve group', entity_id: ['switch.a', 'switch.b']}},
      ...Object.fromEntries(Object.entries({'switch.b': ['off', 'Valve 10'], 'switch.a': ['on', 'Valve 2'], 'switch.c': ['on', 'Dryer'], ...valves}).map(([id, [state, friendly_name]]) => [id, {state, attributes: {friendly_name}}]))};
    t.hass.entities = {'sensor.r': {device_id: 'd'}}; t.el.hass = t.hass;
  };
  assert.doesNotMatch(t.html(), /class="fr2"/, 'no card without the fields');
  t.el._show({...page('f9'), data_schema: [pump[0], ...page('f9').data_schema, pump[1]]});
  states({circuit_flow: 15.5, open_valves: null, valves: 11});
  const card = () => t.html().match(/<ha-card class="fr2">[^]*?<\/ha-card>/)[0];
  const options = attribute => [...card().match(new RegExp(`<select ${attribute}[^]*?</select>`))[0].matchAll(/value="([^"]*)"( selected)?>([^<]*)/g)].map(m => [m[1], !!m[2], m[3]]);
  assert.equal(t.html().match(/data-field="fr2_setting"/g).length, 1, 'only in its own card');
  assert.doesNotMatch(card(), /data-field="pool"/);
  assert.match(card(), /ALPHA2 GO 25-60\. [^<]*a rough value in any other/);
  assert.deepEqual(options('data-field="fr2_setting"'), [['', false, 'Not used (no such pump, or another setting such as AUTOADAPT)'], ['constant_pressure_i', true, 'Constant pressure, I'], ['constant_curve_i', false, 'Constant curve, I']]);
  assert.match(card(), /None selected: calculated with 11 open valves/);
  assert.match(card(), /<b>0\.9 m³\/h<\/b>, calculated with 11 open valves/);
  const fire = (type, target) => t.el.shadowRoot.listeners[type]({target}), search = value => fire('input', {dataset: {valveSearch: ''}, value});
  const listed = () => [...card().matchAll(/<li class="(\w+)"><label><input type="checkbox" data-valve="([^"]*)"( checked)?><span>([^<]*)<\/span><span class="state">([^<]*)/g)].map(m => [m[1], m[4], m[5], !!m[3]]);
  assert.deepEqual(listed(), []);
  assert.doesNotMatch(card(), /data-all-valves/, 'not without a search');
  search(' VALVE ');
  assert.deepEqual(listed(), [['on', 'Valve 2', 'open', false], ['off', 'Valve 10', 'closed', false]], 'matches by name, without the group');
  assert.match(card(), /data-all-valves><span>All 2 found/);
  fire('change', {dataset: {allValves: ''}, checked: true});
  assert.ok(listed().every(v => v[3])); assert.match(card(), /data-all-valves checked>/); assert.match(card(), /\(2 selected\)/);
  search('nothing'); assert.match(card(), /No switch found/);
  search('dry'); fire('change', {dataset: {valve: 'switch.c'}, checked: true});
  search(''); assert.deepEqual(listed().map(v => v[1]), ['Dryer', 'Valve 2', 'Valve 10']);
  fire('change', {dataset: {valve: 'switch.c'}, checked: false});
  assert.deepEqual(listed()[0], ['on', 'Dryer', 'open', false], 'an unticked switch stays visible');
  states({circuit_flow: 3.6, open_valves: 1, valves: 11}, {'switch.b': ['unavailable', 'Valve 10']});
  assert.deepEqual(listed().slice(1), [['on', 'Valve 2', 'open', true], ['missing', 'Valve 10', 'unavailable', true]]);
  assert.match(card(), /<b>0\.2 m³\/h<\/b>, 1 of 11 valves open/);
  states({circuit_flow: 1}); assert.match(card(), /<b>0\.06 m³/);
  assert.deepEqual(listed()[2], ['off', 'Valve 10', 'closed', true]);
  states({circuit_flow: null, reason_code: 'not_configured'});
  assert.match(card(), /Not used: no flow and no circuit 2 estimates\./);
  states({circuit_flow: null, reason_code: 'no_open_valves'});
  assert.match(card(), /No flow, so there are no circuit 2 estimates \(No floor heating valve is open\)\./);
  t.el._show({...t.el._form, errors: {fr2_valves: 'bad'}});
  assert.match(card(), /<span class="error">Out of range</);
  assert.equal(listed().filter(v => v[3]).length, 2, 'an error keeps the selection');

  Object.assign(t.fields, {fr2_setting: {value: ''}, pool: {value: 'automatic'}, show_absent: {checked: false}, buffer_volume: {value: '300'}, hc2_room_set_point: {value: ''}});
  t.click('save'); await tick(); await tick();
  assert.deepEqual(t.of('POST')[1][2], {pool: 'automatic', show_absent: false, buffer_volume: 300, fr2_valves: ['switch.b', 'switch.a']}, 'either card saves both');
}
console.log('HARNESS-COMPLETE');
