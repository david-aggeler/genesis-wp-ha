import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const catalog = JSON.parse(readFileSync(new URL(
  '../../custom_components/genesis_wp/translations/de.json', import.meta.url))).entity.sensor;

// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
export function germanEnums(fixture) {
  const states = structuredClone(fixture.states);
  const labels = {};
  for (const [id, {translation_key}] of Object.entries(fixture.entities)) {
    const entity = states[id];
    if (entity?.attributes.device_class !== 'enum' || !/^(input|holding)_/.test(entity.attributes.register)) continue;
    const {register, options} = entity.attributes;
    entity.entity_id = id;
    entity.state = ({input_1:'hot_water', input_55:'passive_cooling', input_413:'no_test_recorded',
      input_82:'utility_block'})[register] ?? options.at(-1);
    assert.ok(options.includes(entity.state), register);
    labels[id] = catalog[translation_key].state;
    assert.ok(labels[id][entity.state], register);
  }
  const hass = {...fixture, states, language:'de', locale:{language:'de'},
    formatEntityState:({entity_id, state}) => labels[entity_id]?.[state] ?? state,
    localize:key => {
      const match = /^component\.genesis_wp\.entity\.sensor\.(\w+)\.state\.(\w+)$/.exec(key);
      return match && catalog[match[1]]?.state?.[match[2]];
    }};
  const seen = new Set();
  function check(output) {
    for (const [, id, value] of output.matchAll(/data-entity="([^"]+)"[^>]*>(?:(?!data-entity=|class="value")[\s\S])*?class="value"[^>]*>([^<]*)</g)) {
      if (!labels[id]) continue;
      const {state, attributes:{register, raw}} = states[id];
      assert.equal(value, labels[id][state], register);
      assert.ok(![state, String(raw), 'Hot water', 'Passive cooling'].includes(value), register);
      seen.add(register);
    }
  }
  return {hass, check, seen, labels};
}
