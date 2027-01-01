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
// DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-266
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
// DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276 genesis-wp-ha/requirement-42 genesis-wp-ha/ac-277
{
  const t = setup({replies: [{type: 'create_entry'}]}), number = {number: {min: 0.1, max: 3.5, step: 0.1, unit_of_measurement: 'm³/h'}};
  const names = ['constant_pressure_i', 'constant_pressure_ii', 'constant_curve_i'];
  const pump = [
    {name: 'fr2_setting', selector: {select: {options: names, translation_key: 'fr2_setting'}}, description: {suggested_value: 'constant_pressure_i'}},
    {name: 'fr2_flow_constant_pressure_i', selector: number, description: {suggested_value: 0.8, calculated: [0.8, 0.9]}},
    {name: 'fr2_flow_constant_pressure_ii', selector: number, description: {suggested_value: null, calculated: [1.2, 1.2]}},
    {name: 'fr2_flow_constant_curve_i', selector: number, description: {suggested_value: null, calculated: null}}];
  await tick();
  Object.assign(t.el._texts.en, Object.fromEntries(['Constant pressure, I', 'Constant pressure, II', 'Constant curve, I'].map((text, i) => [`component.genesis_wp.selector.fr2_setting.options.${names[i]}`, text])));
  const sensor = attributes => { t.hass.states = {'sensor.r': {state: '1', attributes: {register: 'derived_hc2_return', ...attributes}}}; t.hass.entities = {'sensor.r': {device_id: 'd'}}; t.el.hass = t.hass; };
  assert.doesNotMatch(t.html(), /class="fr2"/, 'no card without the fields');
  const show = (active, errors = {}) => { pump[0].description.suggested_value = active; t.el._form = {...t.el._form, errors, data_schema: [pump[0], ...page('f1').data_schema, ...pump.slice(1)]}; };
  show('constant_pressure_i');
  sensor({circuit_flow: 13.3333, circuit_flow_source: 'display'});
  const card = () => t.html().match(/<ha-card class="fr2">[^]*?<\/ha-card>/)[0];
  assert.equal(t.html().match(/fr2_flow_constant_pressure_i"/g).length, 1, 'only in its own card');
  assert.doesNotMatch(card(), /data-field="pool"/);
  assert.match(card(), /<th>Active level<\/th><th>Reading \[m³\/h\]<\/th><th>Calculated \[m³\/h\]<\/th>/);
  assert.deepEqual([...card().matchAll(/<tr class="mode"><th colspan="3">([^<]+)</g)].map(m => m[1]), ['Constant pressure', 'Constant curve']);
  assert.deepEqual([...card().matchAll(/type="radio"[^>]*value="([^"]*)"( checked)?><span>([^<]*)/g)].map(m => [m[1], !!m[2], m[3].split(',')[0]]),
    [['constant_pressure_i', true, 'I'], ['constant_pressure_ii', false, 'II'], ['constant_curve_i', false, 'I'], ['', false, 'Other setting']]);
  assert.deepEqual([...card().matchAll(/<td>([^<]*)<\/td><\/tr>/g)].map(m => m[1]), ['0.8–0.9', '1.2', '–']);
  assert.match(card(), /data-field="fr2_flow_constant_pressure_i"[^>]* min="0.1" max="3.5" step="0.1" value="0.8"/);
  assert.match(card(), /AUTOADAPT/);
  assert.match(card(), /<b>0\.8 m³\/h<\/b> from the display/);
  show('constant_curve_i', {fr2_flow_constant_curve_i: 'bad'});
  sensor({circuit_flow: 20, circuit_flow_source: 'curve'});
  assert.match(card(), /fr2_flow_constant_curve_i"[^>]*><span class="error">Out of range</);
  assert.match(card(), /<b>1\.2 m³\/h<\/b> calculated/);
  show(null);
  sensor({circuit_flow: null});
  assert.match(card(), /value="" checked><span>Other setting/);
  assert.match(card(), /No flow in use/);
  Object.assign(t.fields, {fr2_setting: {value: ''}, fr2_flow_constant_pressure_i: {value: '0.8'}, fr2_flow_constant_pressure_ii: {value: ''}, fr2_flow_constant_curve_i: {value: ''},
    pool: {value: 'automatic'}, show_absent: {checked: false}, buffer_volume: {value: '300'}, hc2_room_set_point: {value: ''}});
  const query = t.el.shadowRoot.querySelector, asked = [];
  t.el.shadowRoot.querySelector = function (selector) { asked.push(selector); return query.call(this, selector); };
  t.click('save-fr2'); await tick(); await tick();
  assert.ok(asked.includes('[data-field="fr2_setting"]:checked'));
  assert.deepEqual(t.of('POST')[1][2], {pool: 'automatic', show_absent: false, buffer_volume: 300, fr2_flow_constant_pressure_i: 0.8}, 'the whole form is saved');
}
console.log('HARNESS-COMPLETE');
