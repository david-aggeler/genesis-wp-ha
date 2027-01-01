import {germanEnums} from './enums.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const hass=JSON.parse(readFileSync(0,'utf8'));
const german = germanEnums(hass);
globalThis.window=globalThis;
// Upgrade emulation: properties Home Assistant assigned before define are own data properties
// on the element when the class constructor runs (issue-30).
globalThis.HTMLElement=class {constructor(){for(const [k,v] of Object.entries(globalThis.preUpgrade||{}))Object.defineProperty(this,k,{value:v,writable:true,enumerable:true,configurable:true});}attachShadow(){let html='';this.shadowRoot={replaced:0,listeners:{},addEventListener(type,listener){this.listeners[type]=listener;},querySelector(){return null;},querySelectorAll(){return [];},
 get innerHTML(){return html;},set innerHTML(v){html=v;this.replaced++;}};return this.shadowRoot;}};
globalThis.customElements={items:new Map([['hui-view',class {}]]),get(k){return this.items.get(k);},define(k,v){assert.ok(!this.items.has(k),k);this.items.set(k,v);}};
const source=process.argv[2];
await import(pathToFileURL(source));
const Panel=customElements.get('genesis-wp-panel');
assert.ok(Panel);
const p=new Panel(); p.hass=hass;
const html=()=>p.shadowRoot.innerHTML;
const styles=()=>html().split('<style>')[1].split('</style>')[0];
const order=['internal_heat_pump','heating_system','additional_heating_circuits','external_heater','hot_water','cooling','pool','alarms','electric_meter_and_energy','controller'];
const device=c=>Object.entries(hass.devices).find(([,d])=>d.identifiers.some(([dom,id])=>dom==='genesis_wp'&&id===`${hass.entry}_${c}`));
const keyRegs={internal_heat_pump:['input_54','input_9','input_10','input_11'],heating_system:['holding_5','input_12','input_18'],additional_heating_circuits:['derived_hc2_room_set_point','input_40','input_147'],hot_water:['input_15','input_17'],cooling:['input_106'],pool:['input_119','input_120'],controller:['input_13','input_157','input_158']};
const present=c=>c==='alarms'||device(c);
const isAlarmItem=id=>hass.entities[id]&&!hass.entities[id].disabled_by&&['alarms','ksm'].includes(hass.states[id].attributes.group)&&!/^(holding|coil)_/.test(hass.states[id].attributes.register);
const entity=r=>Object.keys(hass.states).find(id=>hass.states[id].attributes.register===r);
// DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-214
{
 const moved=['coil_22','dinput_211','dinput_220','input_30','input_140','holding_16'];
 const expected=moved.map(entity).filter(Boolean).sort();
 assert.ok(expected.includes(entity('holding_16')));
 const rows=body=>[...body.matchAll(/data-entity="([^"]+)"/g)].map(m=>m[1]);
 for(const [language,title] of [['en','Heating system'],['de','Heizungsanlage']]) {
  const panel=new Panel();
  panel.hass={...hass,language};
  panel.route={path:'/genesis-wp/heating_system'};
  const parameters=rows(panel.shadowRoot.innerHTML);
  for(const reg of ['input_12','input_18','holding_3','holding_4','coil_9'])
   assert.ok(parameters.includes(entity(reg)),reg);
  for(const id of expected) assert.ok(!parameters.includes(id),id);
  panel.route={path:'/genesis-wp/controller'};
  const section=panel.shadowRoot.innerHTML.split('>'+title+'<')[1]?.split(/<h[23]|<\/ha-card>/)[0];
  assert.ok(section,title);
  assert.deepEqual(rows(section).sort(),expected);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-255
{
 const axis=['input_19','input_20','input_21','input_22','input_23','input_24','input_25','input_26'].map(entity);
 const listed=['coil_41','holding_116'].map(entity).filter(Boolean);
 assert.ok(axis.every(Boolean)&&listed.length);
 const own=id=>hass.states[id].attributes.group==='heating_circuit_1'||axis.includes(id)||listed.includes(id);
 const views=states=>{const panel=new Panel();panel.hass={...hass,language:'en',states};
  return ['controller','heating_system'].map(c=>{panel.route={path:'/genesis-wp/'+c};return [...panel.shadowRoot.innerHTML.split('<div class="groups">')[1].matchAll(/data-entity="([^"]+)"/g)].map(m=>m[1]);});};
 const [controller,circuit]=views(hass.states);
 assert.ok(controller.length);
 assert.deepEqual(controller.filter(own),[]);
 for(const id of listed) assert.equal(circuit.filter(x=>x===id).length,1,id);
 for(const id of axis) assert.ok(!circuit.includes(id),id);
 // Without a curve the axis values are listed instead of lost.
 const bare=Object.fromEntries(Object.entries(hass.states).map(([id,s])=>{const {curve,...attributes}=s.attributes;return [id,{...s,attributes}];}));
 for(const id of axis) assert.equal(views(bare)[1].filter(x=>x===id).length,1,id);
}
// DHF-TEST: genesis-wp-ha/requirement-36 genesis-wp-ha/ac-211
for (const [circuit,reg] of [['heating_system','holding_5'],['additional_heating_circuits','derived_hc2_room_set_point']]) {
 const id=entity(reg);
 assert.ok(id,reg);
 for (const state of ['21.5','unknown']) {
  const panel=new Panel();
  const attributes={...hass.states[id].attributes};
  delete attributes.reason_code;
  if (state==='unknown'&&reg.startsWith('derived')) attributes.reason_code='not_calibrated';
  panel.hass={...hass,language:'en',states:{...hass.states,[id]:{...hass.states[id],state,attributes}}};
  const tile=panel.shadowRoot.innerHTML.split(`data-tile="${circuit}"`)[1].split('</ha-card>')[0];
  panel.route={path:'/genesis-wp/'+circuit};
  for (const section of [tile,panel.shadowRoot.innerHTML.split('<div class="groups">')[0]]) {
   const reading=section.split(`data-entity="${id}"`)[1]?.split('</div>')[0];
   assert.ok(reading,reg);
   if (reg.startsWith('derived')) assert.match(reading,/estimated.*±1 K/i);
   if (state==='21.5') assert.match(reading,/21\.5/);
   else {
    assert.match(reading,reg.startsWith('derived')?/>Not calibrated</:/>unknown</i);
    assert.doesNotMatch(reading.split('class="value"')[1],/\d/);
   }
  }
 }
}
// DHF-TEST: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-207
{
 const moved=['holding_26','holding_27','holding_61','input_131'];
 for(const [category,registers] of Object.entries({
  controller:[...moved,'input_319','holding_120'],ksm:['input_413'],
  cooling:['input_36'],internal_heat_pump:['input_5','input_48','input_61'],
 })) {
  for(const reg of registers) assert.equal(hass.entities[entity(reg)]?.device_id,device(category)[0],reg);
 }
 const expected=Object.keys(hass.states).filter(id=>
  hass.entities[id].device_id===device('controller')[0] && hass.states[id].attributes.group==='compressor');
 for(const reg of ['holding_26','holding_27','holding_61','input_319','holding_120']) {
  assert.ok(expected.includes(entity(reg)),reg);
 }
 for(const [language,title] of [['en','Compressor'],['de','Verdichter']]) {
  const panel=new Panel();
  panel.hass={...hass,language};
  panel.route={path:'/genesis-wp/controller'};
  const body=panel.shadowRoot.innerHTML;
  const section=body.split('>'+title+'<')[1]?.split(/<h[23]|<\/ha-card>/)[0];
  assert.ok(section,title);
  assert.deepEqual([...section.matchAll(/data-entity="([^"]+)"/g)].map(m=>m[1]).sort(),expected.sort());
  panel.route={path:'/genesis-wp/heating_system'};
  for(const reg of moved) assert.ok(!panel.shadowRoot.innerHTML.includes(`data-entity="${entity(reg)}"`),reg);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-206
const heater=device('external_heater');
assert.ok(heater,'missing External heater child device');
const [heaterId]=heater;
const signals=Object.keys(hass.entities).filter(id=>id.startsWith('binary_sensor.') &&
  hass.entities[id].device_id===heaterId && hass.states[id]);
assert.ok(signals.length,'missing External heater binary signals');
// The driven signal is a state signal: coil-backed enable settings never count (ac-226).
const driven=signals.find(id=>hass.states[id].attributes.register.startsWith('dinput_'));
assert.ok(driven,'missing External heater discrete input');
for (const [language,label,missing,off,on] of [
  ['en','External heater','Unavailable','Not active','1 on'],
  ['de','Externer Zusatzheizer','Nicht verfügbar','Nicht aktiv','1 ein'],
]) {
  const panel=new Panel();
  panel.hass={...hass,language};
  const tab=panel.shadowRoot.innerHTML.match(/data-tab="external_heater"[^>]*>([^<]+)/);
  assert.ok(tab,`missing ${language} External heater tab`);
  assert.equal(tab[1].trim(),label);
  for (const [value,expected] of [['on',on],['unavailable',missing],['unknown',missing],['off',off],['disabled',missing]]) {
    const entities={...hass.entities}, states={...hass.states};
    for (const id of signals) {
      entities[id]={...entities[id],disabled_by:value==='disabled'?'user':null};
      states[id]={...states[id],state:value==='disabled'?'on':id===driven?value:'unavailable'};
    }
    panel.hass={...hass,language,entities,states};
    const tile=panel.shadowRoot.innerHTML.split('data-tile="external_heater"')[1]?.split('</ha-card>')[0];
    assert.equal(tile?.match(/<div class="state">([^<]+)<\/div>/)?.[1],expected,`${language} heater ${value}`);
  }
  const devices={...hass.devices};
  delete devices[heaterId];
  panel.hass={...hass,language,devices};
  assert.doesNotMatch(panel.shadowRoot.innerHTML,/data-tab="external_heater"/);
}
// DHF-TEST: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-226
{
 const [coolingId]=device('cooling');
 const own=Object.keys(hass.entities).filter(id=>hass.entities[id].device_id===coolingId && hass.states[id]);
 const coils=own.filter(id=>id.startsWith('binary_sensor.') && hass.states[id].attributes.register.startsWith('coil_'));
 const isAlarm=id=>hass.states[id].attributes.register.includes('alarm')||hass.states[id].attributes.device_class==='problem';
 const inputs=own.filter(id=>id.startsWith('binary_sensor.') && hass.states[id].attributes.register.startsWith('dinput_') && !isAlarm(id));
 assert.ok(coils.length && inputs.length,'cooling needs a coil and a discrete input');
 for (const [language,off] of [['en','Not active'],['de','Nicht aktiv']]) {
  const states={...hass.states};
  // Only enable coils and state signals stay (no key readings, no alarms), so the tile falls back to the signal summary.
  for (const id of own) if (!coils.includes(id) && !inputs.includes(id)) delete states[id];
  for (const id of coils) states[id]={...states[id],state:'on'};
  for (const id of inputs) states[id]={...states[id],state:'off'};
  const panel=new Panel();
  panel.hass={...hass,language,states};
  const tile=panel.shadowRoot.innerHTML.split('data-tile="cooling"')[1]?.split('</ha-card>')[0];
  assert.equal(tile?.match(/<div class="state">([^<]+)<\/div>/)?.[1],off,`${language} cooling with enable coil on`);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-208 genesis-wp-ha/ac-254
for (const [language,title,ksm,none,quietState,sum,blind,since] of [['en','Alarms','Refrigerant safety (KSM)','No active alarms','Not active','3 active, 1 without data','No alarm data','since'],['de','Alarme','Kältemittel-Sicherheitsmodul (KSM)','Keine aktiven Alarme','Nicht aktiv','3 aktiv, 1 ohne Daten','Keine Alarmdaten','seit']]) {
  const items=Object.keys(hass.states).filter(isAlarmItem);
  const faults=items.filter(id=>hass.states[id].attributes.register!=='input_413');
  const quiet={...hass.states};
  for(const id of faults) quiet[id]={...quiet[id],state:id.startsWith('binary_sensor.')?'off':'0'};
  const show=states=>{const panel=new Panel();panel.hass={...hass,language,states};const overview=panel.shadowRoot.innerHTML;
   const views=Object.fromEntries(order.filter(present).map(c=>{panel.route={path:'/genesis-wp/'+c};return [c,panel.shadowRoot.innerHTML];}));
   panel.route={path:'/genesis-wp/ksm'};return {overview,views,old:panel.shadowRoot.innerHTML};};
  const sections=out=>Object.fromEntries(out.split('data-alarms="').slice(1).map(x=>[x.split('"')[0],x.split('</ha-card>')[0]]));
  const tile=out=>out.split('data-tile="alarms"')[1].split('</ha-card>')[0];
  const calm=show(quiet);
  assert.equal(calm.overview.match(/data-tab="alarms"[^>]*>([^<]+)/)[1].trim(),title);
  assert.doesNotMatch(calm.overview,/data-(tab|tile|section)="ksm"/);
  assert.equal(calm.old,calm.overview);
  assert.ok(tile(calm.overview).includes(`<div class="state">${none}</div>`));
  const parts=sections(calm.views.alarms);
  assert.deepEqual(Object.keys(parts),['internal_heat_pump','heating_system','additional_heating_circuits','external_heater','hot_water','cooling','pool','ksm','electric_meter_and_energy','controller'].filter(c=>device(c)&&items.some(id=>hass.entities[id].device_id===device(c)[0])));
  assert.equal(parts.ksm.match(/<h2>.*?<\/i>([^<]+)<\/h2>/)[1],ksm);
  // One line per alarm with its own light; the row markup runs up to its closing div.
  const row=(out,id)=>out.split(`data-entity="${id}"`)[1].split('</div>')[0];
  const light=out=>out.match(/<i class="light ([a-z]+)"/)?.[1];
  const top=out=>out.split('class="summary"')[1].split('</div>')[0];
  assert.doesNotMatch(calm.views.alarms,/<details/);
  assert.equal(light(top(calm.views.alarms)),'ok'); assert.ok(top(calm.views.alarms).includes(none));
  for(const id of items) {
   const owner=Object.keys(parts).find(c=>device(c)[0]===hass.entities[id].device_id);
   assert.equal(calm.views.alarms.split(`data-entity="${id}"`).length,2,id);
   assert.ok(parts[owner].includes(`data-entity="${id}"`),id);
   assert.equal(light(row(calm.views.alarms,id)),faults.includes(id)?'ok':undefined,id);
   if(faults.includes(id)) assert.match(row(calm.views.alarms,id),new RegExp(`aria-label="[^"]+: ${quietState}"`));
   for(const [c,out] of Object.entries(calm.views)) if(c!=='alarms') assert.ok(!out.includes(`data-entity="${id}"`),`${c}: ${id}`);
  }
  for(const part of Object.values(parts)) assert.equal(light(part),'ok');
  assert.ok(row(calm.views.alarms,entity('input_413')).includes('</span><span class="value">'),'the fan test shows its value');
  // One active alarm of each kind: a problem sensor, a KSM fault and a secondary-unit register.
  const raised=[items.find(id=>quiet[id].attributes.device_class==='problem'),entity('dinput_251'),entity('input_160')];
  assert.ok(raised.every(Boolean));
  const loud={...quiet,[raised[0]]:{...quiet[raised[0]],state:'on'},[raised[1]]:{...quiet[raised[1]],state:'on'},[raised[2]]:{...quiet[raised[2]],state:'1'}};
  const missing=items.find(id=>quiet[id].attributes.device_class==='problem'&&id!==raised[0]);
  loud[missing]={...loud[missing],state:'unavailable'};
  loud[raised[0]].last_changed='2026-12-31T08:42:00Z';
  const alert=show(loud);
  assert.match(alert.overview,/data-tab="alarms"[^>]*>[^<]+<span class="badge">3<\/span>/);
  assert.equal((alert.overview.match(/class="badge"/g)||[]).length,2,'only the Alarms tab and tile count');
  assert.match(tile(alert.overview),/class="badge">3 /);
  const alarmsOut=alert.views.alarms, loudParts=sections(alarmsOut);
  for(const id of raised) assert.equal(light(row(alarmsOut,id)),'active',id);
  assert.match(row(alarmsOut,raised[0]),new RegExp(`<span class="since">${since} [^<]*\\d`));
  assert.equal(light(row(alarmsOut,missing)),'nodata');
  assert.equal(light(loudParts.ksm),'active');
  assert.equal(light(loudParts.heating_system),'ok');
  assert.equal(light(top(alarmsOut)),'active'); assert.ok(top(alarmsOut).includes(sum),top(alarmsOut));
  // No data never reads as a quiet plant, and outranks a quiet part.
  const part=show({...quiet,[raised[1]]:{...quiet[raised[1]],state:'unavailable'}}).views.alarms;
  assert.equal(light(sections(part).ksm),'nodata'); assert.equal(light(top(part)),'nodata');
  const dark={...quiet}; for(const id of faults) dark[id]={...dark[id],state:'unavailable'};
  const out=top(show(dark).views.alarms);
  assert.equal(light(out),'nodata'); assert.ok(out.includes(blind)&&!out.includes(none));
  const css=alarmsOut.split('<style>')[1].split('</style>')[0];
  const size=selector=>css.split(selector+'{')[1].match(/font-size:var\(--ha-font-size-([a-z0-9]+)\)/)[1];
  assert.deepEqual(['.summary','.lights h2','.alarm.loud','.alarm'].map(size),['2xl','xl','m','s']);
}
// DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-200
for (const [language,first,second] of [['en','Circuit 1','Circuit 2'],['de','Heizkreis 1','Heizkreis 2']]) {
  const [id,circuit]=device('heating_system');
  for (const name_by_user of [null,'Upstairs']) {
    const expected=name_by_user||first;
    const panel=new Panel();
    panel.hass={...hass,language,devices:{...hass.devices,[id]:{...circuit,name_by_user}}};
    const overview=panel.shadowRoot.innerHTML;
    assert.equal(overview.match(/data-tab="heating_system"[^>]*>([^<]+)/)[1].trim(),expected);
    assert.equal(overview.match(/data-tab="additional_heating_circuits"[^>]*>([^<]+)/)[1].trim(),second);
    const tile=overview.split('data-tile="heating_system"')[1].split('</ha-card>')[0];
    assert.equal(tile.match(/<span>([^<]+)<\/span>/)[1],expected);
    panel.route={path:'/genesis-wp/heating_system'};
    const section=panel.shadowRoot.innerHTML;
    assert.equal(section.match(/<h2>([^<]+)<\/h2>/)[1],expected);
    assert.doesNotMatch(tile+section,/>(Heating|Heizung|Heating system)\s*</);
  }
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-82
assert.deepEqual([...html().matchAll(/data-section="([^"]+)"/g)].map(m=>m[1]),order.filter(present).filter(c=>c!=='controller'));
if(present('controller')) {
 assert.match(html(),/data-tab="controller"/);
 const flow=html().split('data-flow>')[1].split('</ha-card>')[0];
 for(const r of ['input_13','input_157','input_158']) if(entity(r)) assert.ok(flow.includes(`data-entity="${entity(r)}"`),r);
}
// Tiles carry only key readings the energy flow does not already show.
for(const [c,keys] of Object.entries({internal_heat_pump:[9],heating_system:[18],additional_heating_circuits:[147],hot_water:[15,17],cooling:[106],pool:[119,120]})) {
 const tile=html().split(`data-tile="${c}"`)[1]?.split('</ha-card>')[0]; assert.ok(tile,c);
 for(const k of keys){const id=entity('input_'+k); if(id) assert.ok(tile.includes(`data-entity="${id}"`),c+': '+k);}
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-91
for(const c of order.filter(device).filter(c=>c!=='controller')) {
 const tile=html().split(`data-tile="${c}"`)[1].split('</ha-card>')[0];
 const [did]=device(c);
 if(c==='internal_heat_pump') assert.match(tile,/<div class="state">/,c);
 assert.doesNotMatch(tile,/\d+ values/,c);
 // A tile repeats flow readings only as the fallback for an otherwise empty tile.
 if(tile.includes('<div class="state">')||!(keyRegs[c]||[]).every(r=>['input_10','input_11','input_54','input_157','input_158','input_41','input_12','input_40','input_13'].includes(r))) for(const r of ['input_10','input_11','input_54','input_157','input_158','input_41','input_12','input_40','input_13']) { const id=entity(r); if(id) assert.ok(!tile.includes(`data-entity="${id}"`),c+': '+r); }
}
assert.doesNotMatch(html(),/No key readings/);
const speed=entity('input_54'); hass.states[speed].state='unavailable'; p.hass=hass;
assert.match(html().split(`data-entity="${speed}"`)[1],/unavailable/);
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-83
const alarms=Object.keys(hass.states).filter(id=>id.startsWith('binary_sensor.')&&hass.states[id].attributes.device_class==='problem');
for(const id of alarms) hass.states[id].state='off'; p.hass=hass; assert.doesNotMatch(html(),/\d+ active/);
hass.states[alarms[0]].state='on'; p.hass=hass; assert.match(html(),/1 active/);
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-201
const pump='internal_heat_pump';
const diagram=new (customElements.get('genesis-wp-drawing'))();
diagram.setConfig({device:pump,entry:hass.entry,layout:'diagram'});
diagram.hass=hass;
const chips=new Set([...diagram.shadowRoot.innerHTML.matchAll(/<div class="chip [^"]*"[^>]*data-entity="([^"]+)"/g)].map(m=>m[1]));
assert.ok(chips.has(entity('input_9')));
{
 const panel=new Panel();
 const [device_id]=device(pump);
 const sample={...hass,entities:{...hass.entities},states:{...hass.states}};
 for(const [id,register,state] of [['sensor.extra','input_998','23'],['binary_sensor.extra','dinput_998','on']]) {
  sample.entities[id]={device_id,disabled_by:null};
  sample.states[id]={state,attributes:{register,friendly_name:id,unit_of_measurement:id.startsWith('sensor.')?'°C':undefined}};
 }
 panel.hass=sample;
 panel.route={path:'/genesis-wp/'+pump};
 const groups=panel.shadowRoot.innerHTML.split('>Measurements<')[1].split('>Limits and settings<')[0];
 const [measurements,status]=groups.split('>Status<');
 assert.match(measurements,/data-entity="sensor\.extra"/);
 assert.match(status,/data-entity="binary_sensor\.extra"/);
 for(const id of chips) assert.ok(!groups.includes(`data-entity="${id}"`),id);
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-204
{
 const fan=entity('input_413');
 assert.ok(fan);
 assert.ok(!chips.has(fan));
 const panel=new Panel();
 panel.hass=hass;
 panel.route={path:'/genesis-wp/alarms'};
 assert.ok(panel.shadowRoot.innerHTML.includes(`data-entity="${fan}"`));
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-202
for(const register of ['holding_5','derived_hc2_room_set_point']) {
 assert.ok(chips.has(entity(register)),register);
}
for(const [circuit,limits] of [
 ['heating_system',['holding_4','holding_3','coil_9']],
 ['additional_heating_circuits',['holding_107','holding_108','coil_11']],
]) {
 const panel=new Panel();
 panel.hass=hass;
 panel.route={path:'/genesis-wp/'+circuit};
 const settings=panel.shadowRoot.innerHTML.split('>More values<')[1].split('</ha-card>')[0];
 for(const register of limits) {
  const id=entity(register);
  assert.ok(id,register);
  assert.ok(!chips.has(id),register);
  assert.ok(settings.includes(`data-entity="${id}"`),circuit+': '+register);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-84
for(const c of order.filter(device)) {
 p.route={path:'/genesis-wp/'+c};
 const body=html();
 // DHF-TEST: genesis-wp-ha/requirement-44 genesis-wp-ha/ac-271
 // The groups keep their order; one without readings is left out.
 const at=['Measurements','Status','Limits and settings'].map(group=>body.indexOf('>'+group+'<')).filter(i=>i>=0);
 if(c!=='cooling') assert.deepEqual(at,[...at].sort((a,b)=>a-b),c); // there the settings stand beside the card
 assert.doesNotMatch(body,/<div class="readings"><\/div>/,c);
 assert.doesNotMatch(body,/<details/,'nothing is collapsed');
 const [did]=device(c);
 for(const [id,e] of Object.entries(hass.entities).filter(([,e])=>e.device_id===did&&!e.disabled_by)) {
  const s=hass.states[id]; if(!s) continue;
  const count=body.split(`data-entity="${id}"`).length-1;
  if(s.attributes.group==='heating_system') assert.equal(count,0,id);
  else if(c==='controller'&&s.attributes.group==='heating_circuit_1') assert.equal(count,0,id);
  else if(isAlarmItem(id)) assert.equal(count,0,id);
  // The drawing shows the compressor speed in the compressor symbol, not in a chip (ac-203).
  else if(c===pump&&(chips.has(id)||s.attributes.register==='input_5')&&/^(input_|dinput_|derived_)/.test(s.attributes.register)&&s.attributes.device_class!=='problem')
   assert.equal(count,Number(keyRegs[c].includes(s.attributes.register)),id);
  else if(!/curve at/i.test(s.attributes.friendly_name||'')) assert.equal(count,1+(!['cooling','heating_system','additional_heating_circuits'].includes(c)&&(keyRegs[c]||[]).includes(s.attributes.register)),id); // cooling (ac-271) and the circuits (ac-280) repeat nothing
 }
 if(['heating_system','additional_heating_circuits'].includes(c)) assert.match(body,/<genesis-wp-heating-curve/);
}
p.route={path:'/genesis-wp'}; assert.match(html(),/data-tile=/);
// DHF-TEST: genesis-wp-ha/requirement-22 genesis-wp-ha/ac-86
{
  const rows=[...html().matchAll(/<div class="reading(?: [^"]*)?"[^>]*>/g)].map(m=>m[0]);
  assert.ok(rows.length);
  for (const r of rows) { assert.match(r,/role="button"/); assert.match(r,/tabindex="0"/); }
  const events=[]; p.dispatchEvent=e=>events.push(e);
  const id=html().match(/data-entity="([^"]+)"/)[1];
  const stop=()=>{};
  p._activate({target:{closest:()=>({dataset:{entity:id}})},stopPropagation:stop});
  assert.equal(events.length,1); assert.equal(events[0].type,'hass-more-info');
  assert.deepEqual(events[0].detail,{entityId:id}); assert.ok(events[0].bubbles&&events[0].composed);
  p._activate({target:{closest:()=>({dataset:{section:'internal_heat_pump'}})},stopPropagation:stop});
  assert.equal(events.length,1);
  assert.match(html(),/>Measurements</);
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-84 (tab strip)
{
  p.route={path:'/genesis-wp'};
  const tabs=[...html().matchAll(/<button role="tab" data-tab="([^"]*)"/g)].map(m=>m[1]);
  assert.deepEqual(tabs,['','history',...order.filter(present),'settings']);
  const stop=()=>{};
  p._activate({target:{closest:()=>({dataset:{tab:'heating_system'}})},stopPropagation:stop});
  assert.match(html(),/data-tab="heating_system" aria-selected="true"/);
  assert.match(html(),/>More values</);
  p._activate({target:{closest:()=>({dataset:{tab:''}})},stopPropagation:stop});
  assert.match(html(),/data-tab="" aria-selected="true"/);
  assert.match(html(),/data-tile=/);
}
// DHF-TEST: genesis-wp-ha/requirement-22 genesis-wp-ha/ac-87
{
  p.route={path:'/genesis-wp'};
  const before=p.shadowRoot.replaced;
  p.hass=hass; p.hass={...hass};
  assert.equal(p.shadowRoot.replaced,before,'unchanged markup must not replace the DOM');
  const {morph}=await import(pathToFileURL(source.replace('genesis-wp-panel.js','patch.js')));
  const el=(name,attrs={},kids=[])=>({nodeType:1,nodeName:name,childNodes:kids,attrs:{...attrs},
   get attributes(){return Object.entries(this.attrs).map(([name,value])=>({name,value}));},
   hasAttribute(n){return n in this.attrs;},getAttribute(n){return this.attrs[n]??null;},setAttribute(n,v){this.attrs[n]=v;},removeAttribute(n){delete this.attrs[n];}});
  const text=v=>({nodeType:3,nodeName:'#text',nodeValue:v,childNodes:[]});
  const live={childNodes:[el('DIV',{'data-entity':'sensor.a'},[text('1 C')]),el('DETAILS',{open:''},[])]};
  const target=live.childNodes[0];
  const parent=kids=>({childNodes:kids,appendChild(n){this.childNodes.push(n);},
   replaceChild(n,o){this.childNodes[this.childNodes.indexOf(o)]=n;},removeChild(o){this.childNodes.splice(this.childNodes.indexOf(o),1);}});
  Object.assign(live,parent(live.childNodes));
  assert.equal(morph(live,{childNodes:[el('DIV',{'data-entity':'sensor.a',class:'x'},[text('2 C')]),el('DETAILS',{},[])]}),0);
  assert.equal(live.childNodes[0],target); assert.equal(target.childNodes[0].nodeValue,'2 C'); assert.equal(target.attrs.class,'x');
  assert.ok('open' in live.childNodes[1].attrs,'user-opened details stay open');
  // A structural change elsewhere replaces only that node: the clicked value stays the same node.
  const details=live.childNodes[1];
  assert.equal(morph(live,{childNodes:[el('DIV',{'data-entity':'sensor.a',class:'x'},[text('2 C')]),el('SPAN'),el('P')]}),2);
  assert.equal(live.childNodes[0],target,'unchanged sibling kept'); assert.notEqual(live.childNodes[1],details);
  assert.equal(live.childNodes[1].nodeName,'SPAN'); assert.equal(live.childNodes[2].nodeName,'P');
  assert.equal(morph(live,{childNodes:[el('DIV',{'data-entity':'sensor.a',class:'x'},[text('2 C')])]}),2,'surplus nodes removed');
  assert.equal(live.childNodes.length,1); assert.equal(live.childNodes[0],target);

  // DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-212
  // Reconcile the rendered selects, each in its own container: the plant in the
  // toolbar, the language on the Settings tab. After manual selection the live
  // index survives changes to the selected attributes on reused options.
  const panel = new Panel();
  const profile = {...hass, locale:{language:'de'}};
  panel.route = {path:'/genesis-wp/settings'};
  panel.hass = {...profile, devices:{...hass.devices,
    other_dev:{identifiers:[['genesis_wp','other_controller']], name:'Controller'}}};
  const root = panel.shadowRoot;
  function toolbar() {
    const selects = [...root.innerHTML.matchAll(/<select data-(entry|language)[^>]*>(.*?)<\/select>/gs)]
      .map(([,role,body]) => {
        const options = [...body.matchAll(/<option value="([^"]+)"( selected)?>/g)]
          .map(([,value,selected]) => el('OPTION', selected ? {value,selected:''} : {value}));
        return Object.assign(el('SELECT',{[role]:''}), parent(options), {
          selectedIndex:options.findIndex(o=>o.hasAttribute('selected')),
          value(){return this.childNodes[this.selectedIndex]?.attrs.value;},
        });
      });
    return parent(['entry','language'].map(role =>
      Object.assign(el('DIV'), parent(selects.filter(n => n.hasAttribute(role))))));
  }
  const controls = toolbar();
  const control = role => controls.childNodes.flatMap(n=>n.childNodes).find(n=>n.hasAttribute(role));
  function choose(role,value) {
    const select = control(role);
    assert.notEqual(select.value(),value);
    select.selectedIndex = select.childNodes.findIndex(o=>o.attrs.value===value);
    root.listeners.change({target:{dataset:select.attrs,value:select.value()}});
    morph(controls,toolbar());
  }
  choose('language','en');
  choose('entry','other');
  choose('entry',hass.entry);
  panel.hass = profile;
  morph(controls,toolbar());
  assert.equal(control('entry'),undefined);
  assert.equal(control('language').value(),'en');
  assert.match(root.innerHTML,/>Circuit 1</);
  choose('language','profile');
  assert.match(root.innerHTML,/>Heizkreis 1</);
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-88
{
  p.route={path:'/genesis-wp'};
  assert.doesNotMatch(html(),/<select data-entry/);
  const other={...hass,devices:{...hass.devices,other_dev:{identifiers:[['genesis_wp','other_controller']],name:'Controller'}}};
  p.hass=other;
  assert.match(html(),/<select data-entry/);
  assert.match(html(),new RegExp(`<option value="${hass.entry}" selected>`));
  p._selectEntry('other_controller'.replace('_controller',''));
  assert.match(html(),/<option value="other" selected>/);
  assert.deepEqual([...html().matchAll(/data-tab="([^"]*)"/g)].map(m=>m[1]),['','controller','settings']);
  p._selectEntry(hass.entry); p.hass=hass;
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-89
{
  p.route={path:'/genesis-wp'};
  for(const [r,label] of [['input_54','Compressor'],['input_9','Condenser out'],['input_10','From ground'],['input_12','Circuit 1 supply'],['input_13','Outdoor']]) {
    const id=entity(r); if(!id) continue;
    assert.match(html(),new RegExp(`data-entity="${id.replaceAll('.','\\.')}"[^>]*><span class="label"[^>]*>${label}</span>`),r);
  }
  p.hass={...hass,language:'de'};
  if(entity('input_54')) assert.match(html(),/>Verdichter</);
  p.hass=hass;
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-90
{
  const css=styles();
  assert.ok(css.length>500);
  assert.doesNotMatch(css,/font-size\s*:\s*[\d.]+(px|em|rem|pt)/,'font sizes come from theme tokens');
  assert.doesNotMatch(css,/#[0-9a-f]{3,6}\b|rgba?\(/i,'colors come from theme variables');
  p._activate({target:{closest:()=>({dataset:{tab:'internal_heat_pump'}})}});
  const body=html();
  assert.ok(body.indexOf('<genesis-wp-drawing data-diagram="internal_heat_pump"')<body.indexOf('>Measurements<'),'diagram heads the tab');
  p._activate({target:{closest:()=>({dataset:{tab:'heating_system'}})}});
  assert.ok(html().indexOf('<genesis-wp-heating-curve')<html().indexOf('<div class="groups">'),'curve above the lists');
  // DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-280
  for(const c of ['heating_system','additional_heating_circuits'].filter(device)) {
    p._activate({target:{closest:()=>({dataset:{tab:c}})}});
    const order=['<ha-card class="keys">','<div class="graphics">','<genesis-wp-heating-curve',...c==='heating_system'?[]:['<genesis-wp-pump'],'<div class="groups">'].map(part=>html().indexOf(part));
    assert.equal(html().split('<div class="groups">')[1].split('<ha-card>').length-1,1,c+': one card for the rest');
    assert.ok(order[0]>0&&order.every((at,i)=>!i||at>order[i-1]),c+': '+order);
  }
  assert.match(html(),/\.curves\{max-width:720px/);
}
// Regression for issue-49: the layout follows the panel's width, not the window's, which includes the sidebar.
{
 const css=styles();
 assert.match(css,/main\{container-type:inline-size/);
 assert.match(css,/@container \(max-width:870px\)\{\.head,\.head\.curve\{grid-template-columns:minmax\(0,1fr\)\}\.flow\{flex-direction:column\}/);
 assert.doesNotMatch(css,/@media[^{]*width/);
 assert.match(css,/\.check>span:not\(\.value\)\{[^}]*overflow-wrap:anywhere/);
 for(const language of ['en','de']) {const panel=new Panel(); panel.hass={...hass,language}; assert.match(panel.shadowRoot.innerHTML,new RegExp(`<main[^>]* lang="${language}"`));}
}
// DHF-TEST: genesis-wp-ha/requirement-44 genesis-wp-ha/ac-270 genesis-wp-ha/ac-271
if(device('cooling')) {
 const show=(values,language='en')=>{
  const states={...hass.states};
  for(const [register,state] of Object.entries(values)) {
   const id=entity(register); states[id]={...states[id],state};
  }
  const panel=new Panel(); panel.hass={...hass,language,states}; panel.route={path:'/genesis-wp/cooling'};
  const body=panel.shadowRoot.innerHTML;
  return {body,card:body.split('data-cooling=')[1]?.split('</ha-card>')[0]};
 };
 const winter={dinput_245:'off',coil_33:'off',holding_298:'auto',input_13:'3.7',holding_303:'25.0',input_40:'32.2',holding_302:'21.0'};
 const head=card=>[card.match(/^"(\w+)"/)[1],card.match(/class="now"[^>]*>([^<]*)</)[1]];
 const lights=card=>[...card.matchAll(/class="check"[^>]*><i class="light (\w+)"/g)].map(m=>m[1]);
 const gauges=card=>[...card.matchAll(/data-gauge="(\w+)"/g)].map(m=>m[1]);
 {
  const {body,card}=show(winter);
  assert.deepEqual(head(card),['off','Cooling off']); assert.deepEqual(lights(card),['off','ok']); assert.deepEqual(gauges(card),['outdoor']);
  const [at,mark]=[...card.matchAll(/--at:([\d.]+)%/g)].map(m=>Number(m[1]));
  assert.ok(Math.abs(at-13.7/45*100)<.1&&Math.abs(mark-35/45*100)<.1,'scale -10 to 35 °C');
  const own=Object.keys(hass.entities).filter(id=>hass.entities[id].device_id===device('cooling')[0]&&hass.states[id]?.attributes.register&&!['alarms','ksm'].includes(hass.states[id].attributes.group));
  for(const id of own) assert.equal(body.split(`data-entity="${id}"`).length-1,1,id);
  assert.ok(body.split('>Limits and settings<')[1].includes(`data-entity="${entity('input_36')}"`),'the integral is listed, not a status');
  const visible=body.replace(/<style>.*?<\/style>/s,'').replace(/<[^>]*>/g,' '); // the full names stay in the tooltips
  assert.doesNotMatch(visible,/Mixing Valve 1|Set Point Minimum|kW/);
 }
 assert.deepEqual(head(show(winter,'de').card),['off','Kühlung aus']);
 assert.deepEqual(head(show({...winter,coil_33:'on'}).card),['off','Cooling not running']);
 {
  const {card,body}=show({...winter,coil_33:'on',dinput_245:'on',input_13:'28.1',input_40:'21.4'});
  assert.deepEqual(head(card),['ok','Cooling running']); assert.deepEqual(lights(card),['ok','ok']); assert.deepEqual(gauges(card),['supply','outdoor']);
  assert.equal(body.split(`data-entity="${entity('holding_302')}"`).length-1,1,'the target is not listed twice');
 }
 for(const mode of ['cool','heat']) {
  const {card,body}=show({...winter,holding_298:mode});
  assert.deepEqual(gauges(card),[],mode); assert.deepEqual(lights(card),['off',mode==='cool'?'ok':'off']);
  assert.ok(body.includes(`data-entity="${entity('holding_303')}"`),'the minimum is listed instead');
 }
 assert.equal(head(show({...winter,dinput_245:'unavailable'}).card)[0],'nodata');
 assert.doesNotMatch(show({...winter,input_13:'unavailable'}).card,/class="track"/);
 // Another plant without the signal keeps the plain head.
 const panel=new Panel(),states={...hass.states}; delete states[entity('dinput_245')];
 panel.hass={...hass,states}; panel.route={path:'/genesis-wp/cooling'};
 assert.doesNotMatch(panel.shadowRoot.innerHTML,/data-cooling=/);
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-91 (energy flow)
{
  p.route={path:'/genesis-wp'}; p._activate({target:{closest:()=>({dataset:{tab:''}})}});
  const flow=html().split('<ha-card data-flow>')[1].split('</ha-card>')[0];
  const nodes=[...flow.matchAll(/data-node="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(nodes.length>=2,nodes.join());
  assert.equal((flow.match(/class="pipe"/g)||[]).length,nodes.length-1);
  // DHF-TEST: genesis-wp-ha/requirement-41 genesis-wp-ha/ac-264
  {
    const node=flow.split('data-node="ground"')[1].split('data-node=')[0];
    const at=['input_10','input_11','derived_brine_temperature_difference','derived_ground_heat'].map(r=>node.indexOf(`data-entity="${entity(r)}"`));
    assert.ok(at.every((x,i)=>x>(i?at[i-1]:0)),at.join());
    assert.match(node.slice(at[3]),/≈/); assert.doesNotMatch(node.slice(at[2],at[3]),/≈/);
  }
  // DHF-TEST: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-269
  {
    const id='sensor.metered_power', own=entity('input_158');
    const meter={entity_id:id,state:'0.512',attributes:{register:'derived_metered_power',origin:'computed',unit_of_measurement:'kW',device_class:'power'}};
    const metered={...hass,states:{...hass.states,[id]:meter},entities:{...hass.entities,[id]:{...hass.entities[own]}}};
    for(const [language,pump,external] of [['en','Compressor power in','Power in, external meter'],['de','Leistungsaufnahme Verdichter','Leistung laut externem Zähler']]) {
      const panel=new Panel(); panel.hass={...metered,language};
      const node=panel.shadowRoot.innerHTML.split('data-node="heat_pump"')[1].split('data-node=')[0];
      assert.ok(node.indexOf(`>${pump}<`)>0&&node.indexOf(`>${external}<`)>node.indexOf(`>${pump}<`),language);
      assert.match(node,/0\.512 kW/);
    }
    assert.doesNotMatch(flow,/external meter/);
  }
  // DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-253
  if(device('buffer_tank')) {
    assert.match(flow,/<\/ha-icon>Buffer tank<\/h3>/);
    assert.ok(flow.includes(`data-entity="${entity('input_41')}"`));
    const overview=html();
    assert.doesNotMatch(overview,/data-(tab|tile|section)="buffer_tank"/);
    p.route={path:'/genesis-wp/buffer_tank'};
    assert.equal(html(),overview);
  }
  if(entity('input_12')&&entity('input_40')) { assert.match(flow,/>Circuit 1 supply</); assert.match(flow,/>Circuit 2 supply</); }
  for(const m of flow.matchAll(/--pipe:([^"]+)"/g)) assert.match(m[1],/^(#[0-9a-f]{6}|var\(--divider-color\))$/);
  // Heating sections head with the curve, titled as such.
  p._activate({target:{closest:()=>({dataset:{tab:'heating_system'}})}});
  const head=html().split('<div class="head')[1].split('<div class="groups">')[0];
  if(device('heating_system')&&Object.values(hass.states).some(s=>Array.isArray(s.attributes.curve))) assert.match(head,/<genesis-wp-heating-curve/);
  assert.doesNotMatch(head,/<genesis-wp-drawing/);
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-91 (tiles are never empty)
{
  p.route={path:'/genesis-wp'}; p._activate({target:{closest:()=>({dataset:{tab:''}})}});
  for(const c of order.filter(device).filter(c=>c!=='controller')) {
    const tile=html().split(`data-tile="${c}"`)[1].split('</ha-card>')[0];
    assert.match(tile,/<div class="reading|<div class="state">/,c);
  }
  assert.doesNotMatch(html(),/\d+ alarms ok/);
  p._activate({target:{closest:()=>({dataset:{tab:'internal_heat_pump'}})}});
  for(const [r,label] of [['input_4','Gears available'],['input_60','Blocked'],['dinput_218','Brine pump on'],['dinput_225','OK to start']]) {
    const id=entity(r); if(!id) continue;
    assert.match(html(),new RegExp(`data-entity="${id.replaceAll('.','\\.')}"[^>]*><span class="label"[^>]*>${label}</span>`),r);
  }
  assert.match(html(),/<div class="hint">/);
  assert.match(html(),/<main class="wide"/,'a diagram tab uses the full panel width');
  // A tab click navigates, so a later route set from HA keeps the tab (round 6 regression).
  {const saved={location:globalThis.location,history:globalThis.history,dispatchEvent:globalThis.dispatchEvent};
   const pushed=[],fired=[];globalThis.location={href:'http://ha.local/genesis-wp?entry=x'};
   globalThis.history={pushState:(s,t,url)=>{pushed.push(String(url));globalThis.location={href:String(url)};}};
   globalThis.dispatchEvent=e=>fired.push(e.type);
   p._activate({target:{closest:()=>({dataset:{tab:'internal_heat_pump'}})}});
   assert.deepEqual(pushed,['http://ha.local/genesis-wp/internal_heat_pump?entry=x']);assert.deepEqual(fired,['location-changed']);
   p.route={prefix:'/genesis-wp',path:'/internal_heat_pump'};assert.match(html(),/data-diagram="internal_heat_pump"/);
   p._activate({target:{closest:()=>({dataset:{tab:'internal_heat_pump'}})}});assert.equal(pushed.length,1,'no push for the current tab');
   Object.assign(globalThis,saved);}
  assert.match(styles(),/\.diagram\.overflow \.hint\{display:block\}/,'hint follows the diagram overflow, not the viewport');
  assert.doesNotMatch(styles(),/max-width:870px\)\{\.diagram \.hint/);
  {const classes=new Set();const box={scrollWidth:976,clientWidth:710,classList:{toggle:(c,on)=>on?classes.add(c):classes.delete(c)}};
   p._overflow(box);assert.ok(classes.has('overflow'));box.clientWidth=1200;p._overflow(box);assert.ok(!classes.has('overflow'));}
}
// DHF-TEST: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-251 genesis-wp-ha/ac-147
{
 // DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-252
 assert.equal(globalThis.customCards,undefined);
 assert.deepEqual([...customElements.items.keys()].sort(),['genesis-wp-drawing','genesis-wp-heating-curve','genesis-wp-overview','genesis-wp-panel','genesis-wp-pump','genesis-wp-settings','hui-view']);
 const selected=root=>[...root.innerHTML.matchAll(/data-tab="([^"]*)" aria-selected="true"/g)].map(m=>m[1]);
 for(const [language,label] of [['en','History'],['de','Verlauf']]) for(const open of [
  panel=>{panel.route={path:'/genesis-wp/history'};},
  panel=>panel._activate({target:{closest:()=>({dataset:{tab:'history'}})}}),
 ]) {
  const panel=new Panel(),root=panel.shadowRoot;
  const view=new (customElements.get('genesis-wp-overview'))();
  view.dataset={overview:hass.entry};
  root.querySelectorAll=s=>s==='[data-overview]'&&root.innerHTML.includes('data-overview=')?[view]:[];
  panel._language=language;
  panel.hass={...hass,language:'en',locale:{language:'en'}};
  assert.equal(root.innerHTML.match(/data-tab="history"[^>]*>([^<]+)/)[1],label);
  assert.equal(view.config,undefined);
  open(panel);
  assert.deepEqual(selected(root),['history']);
  assert.equal(root.innerHTML.split(/<main[^>]*>/)[1],`<genesis-wp-overview data-overview="${hass.entry}"></genesis-wp-overview></main>`);
  assert.deepEqual(view.config,{entry:hass.entry,panel_language:language});
  assert.match(view.shadowRoot.innerHTML,language==='de'?/>Starts heute</:/>Starts today</);
  // Another plant without a heat pump section: no History tab, the overview shows instead.
  panel.hass={...hass,devices:{...hass.devices,other_dev:{identifiers:[['genesis_wp','other_controller']],name:'Controller'}}};
  panel._selectEntry('other');
  assert.deepEqual(selected(root),['']);
  assert.doesNotMatch(root.innerHTML,/data-tab="history"|<genesis-wp-overview/);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-97
{
  for(const c of order.filter(device)) {
    p._activate({target:{closest:()=>({dataset:{tab:c}})}});
    const drawings=(html().match(/<genesis-wp-drawing/g)||[]).length;
    assert.equal(drawings,c==='internal_heat_pump'?1:0,c);
    if(c!=='internal_heat_pump') assert.doesNotMatch(html(),/<main class="wide"/,c);
  }
}
// DHF-TEST: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
{
 const flow=entity('derived_hc2_flow');
 const tab=(c,states)=>{const panel=new Panel();panel.hass={...hass,states};panel.route={path:'/genesis-wp/'+c};return panel.shadowRoot.innerHTML;};
 assert.ok(tab('additional_heating_circuits',hass.states).includes(`<genesis-wp-pump data-pump="${flow}">`));
 assert.doesNotMatch(tab('heating_system',hass.states),/<genesis-wp-pump/);
 const {[flow]:_,...without}=hass.states;
 assert.doesNotMatch(tab('additional_heating_circuits',without),/<genesis-wp-pump/);
}
// DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-98 genesis-wp-ha/ac-99 genesis-wp-ha/ac-100 genesis-wp-ha/ac-101
{
  const extras={heating_system:{min:'holding_4',max:'holding_3',stop:'holding_16',measured:'input_12'},
   additional_heating_circuits:{min:'holding_107',max:'holding_108',stop:'holding_16',measured:'input_40'}};
  for(const [c,want] of Object.entries(extras)) {
    if(!device(c)) continue;
    p._activate({target:{closest:()=>({dataset:{tab:c}})}});
    const card=html().match(/<genesis-wp-heating-curve[^>]*>/)?.[0];
    assert.ok(card,c);
    for(const [k,r] of Object.entries(want)) {
      const id=entity(r);
      if(id) assert.match(card,new RegExp(`data-${k}="${id.replaceAll('.','\\.')}"`),c+': '+k);
      else assert.doesNotMatch(card,new RegExp(`data-${k}=`),c+': '+k+' absent');
    }
    // The config handed to the curve card carries exactly the extras that exist (ac-100).
    const data=Object.fromEntries([...card.matchAll(/data-(\w+)="([^"]+)"/g)].map(m=>[m[1],m[2]]));
    const config=p._curveConfig(data);
    assert.equal(config.entity,data.curve);
    // DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-256
    const n=c==='heating_system'?1:2;
    assert.equal(config.title,`Heating curve ${n}`);
    { const german=new Panel();german.hass={...hass,language:'de'};german.route={path:'/genesis-wp/'+c};assert.equal(german._curveConfig(data).title,`Heizkurve ${n}`); }
    for(const k of Object.keys(want)) assert.equal(config[k],entity(want[k]),c+': config '+k);
    // DHF-TEST: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-214
    const chart=new (customElements.get('genesis-wp-heating-curve'))();
    chart.setConfig(config);
    chart.hass=hass;
    assert.match(chart.shadowRoot.innerHTML,/<line class="stop"/,c);
    assert.equal(chart.shadowRoot.innerHTML.match(/<circle class="dot"/g)?.length,7,c);
    // ac-101: parameters after the curve, no curve-point rows.
    const body=html();
    assert.ok(body.indexOf('<genesis-wp-heating-curve')<body.indexOf('<div class="groups">'),c);
    assert.doesNotMatch(body.split('<div class="groups">')[1],/curve at [^<]* outdoor/i,c);
  }
  // A missing extra entity: no attribute, so the card config has no key for it.
  const without={...hass,states:{...hass.states}};
  const max=entity('holding_3'); if(max){delete without.states[max]; p.hass=without;
   p._activate({target:{closest:()=>({dataset:{tab:'heating_system'}})}});
   assert.doesNotMatch(html().match(/<genesis-wp-heating-curve[^>]*>/)[0],/data-max=/);
   assert.equal(p._curveConfig({curve:'sensor.x'}).max,undefined);
   p.hass=hass;}
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-212
{
 const key = 'genesis_wp.panel_language';
 const stored = new Map([[key, 'invalid']]);
 globalThis.localStorage = {getItem:k=>stored.get(k), setItem:(k,v)=>stored.set(k,v)};
 const profile = {...hass, locale:{language:'en'}, language:'en'};
 const original = structuredClone(profile);
 const panel = new Panel();
 panel.hass = profile;
 const root = panel.shadowRoot;
 const choose = language => root.listeners.change({target:{dataset:{language:''}, value:language}});
 panel.route = {path:'/genesis-wp/settings'};
 const control = root.innerHTML.match(/<select data-language[^>]*>(.*?)<\/select>/s)?.[1] || '';
 assert.deepEqual([...control.matchAll(/<option value="([^"]+)"[^>]*>([^<]+)/g)].map(m=>m.slice(1)),
   [['profile','Profile'],['en','English'],['de','Deutsch']]);
 assert.match(control, /value="profile" selected/);
 choose('de');
 assert.equal(stored.get(key), 'de');
 panel.route = {path:'/genesis-wp'};
 assert.match(root.innerHTML, /data-tab="heating_system"[^>]*>Heizkreis 1</);
 assert.match(root.innerHTML.split('data-tile="internal_heat_pump"')[1].split('</ha-card>')[0], />Wärmepumpe</);
 assert.match(root.innerHTML, />Verdichter</);
 const restored = new Panel();
 restored.route = {path:'/genesis-wp/settings'};
 restored.hass = profile;
 assert.match(restored.shadowRoot.innerHTML, /value="de" selected/);
 assert.match(restored.shadowRoot.innerHTML, /data-tab="heating_system"[^>]*>Heizkreis 1</);
 panel.route = {path:'/genesis-wp/heating_system'};
 assert.match(root.innerHTML, /<h2>Heizkreis 1<\/h2>/);
 const card = new (customElements.get('genesis-wp-drawing'))();
 card.dataset = {diagram:'internal_heat_pump', entry:hass.entry};
 root.querySelectorAll = selector => selector === '[data-diagram]' ? [card] : [];
 panel.route = {path:'/genesis-wp/internal_heat_pump'};
 const chipLabel = register => card.shadowRoot.innerHTML.split(`data-register="${register}"`)[1]
   ?.match(/^[^>]*><span class="label">([^<]+)/)?.[1];
 assert.equal(chipLabel('input_61'), 'Stufe');
 assert.equal(chipLabel('derived_hc2_return'), 'HK2 Rücklauf');
 assert.deepEqual(profile, original);
 choose('profile');
 assert.equal(stored.get(key), 'profile');
 assert.equal(chipLabel('input_61'), 'Gear');
 assert.equal(chipLabel('derived_hc2_return'), 'HC2 return');
 const reset = new Panel();
 reset.route = {path:'/genesis-wp/settings'};
 reset.hass = profile;
 assert.match(reset.shadowRoot.innerHTML, /value="profile" selected/);
 assert.match(root.innerHTML, /data-tab="heating_system"[^>]*>Circuit 1</);
 panel.hass = {...profile, locale:{language:'de'}};
 assert.equal(chipLabel('input_61'), 'Stufe');
 choose('en');
 assert.equal(chipLabel('input_61'), 'Gear');
 const messages = [];
 const debug = console.debug;
 try {
   console.debug = (...args) => messages.push(args.join(' '));
   globalThis.localStorage = {
     getItem(k) {
       if (k === key) throw new Error('denied');
       return k === 'genesis_wp_debug' ? '1' : null;
     },
     setItem() { throw new Error('denied'); },
   };
   const fallback = new Panel();
   fallback.route = {path:'/genesis-wp/settings'};
   fallback.hass = profile;
   assert.match(fallback.shadowRoot.innerHTML, /value="profile" selected/);
   fallback.shadowRoot.listeners.change({target:{dataset:{language:''}, value:'de'}});
   assert.match(fallback.shadowRoot.innerHTML, />Heizkreis 1</);
   assert.ok(messages.some(message => message.includes('Cannot read panel language')));
   assert.ok(messages.some(message => message.includes('Cannot save panel language')));
 } finally {
   console.debug = debug;
 }
 delete globalThis.localStorage;
}
// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-228
{
 const catalog = JSON.parse(readFileSync(new URL('../../custom_components/genesis_wp/translations/de.json', import.meta.url))).entity;
 const resources = {};
 for (const [platform, keys] of Object.entries(catalog))
  for (const [key, {state}] of Object.entries(keys)) for (const [value, label] of Object.entries(state || {}))
   resources[`component.genesis_wp.entity.${platform}.${key}.state.${value}`] = label;
 const id = entity('input_1');
 const states = {...hass.states, [id]: {...hass.states[id], entity_id: id, state: 'heat'}};
 assert.ok(states[id].attributes.options.includes('heat'));
 const calls = [];
 let resolve;
 const loaded = new Promise(r => { resolve = r; });
 const stored = new Map([['genesis_wp.panel_language', 'de']]);
 globalThis.localStorage = {getItem:k=>stored.get(k), setItem:(k,v)=>stored.set(k,v)};
 const english = {...hass, states, language:'en', locale:{language:'en'},
  formatEntityState:({state}) => ({heat:'Heat'})[state] ?? state,
  callWS(message) {
   if (message.type !== 'frontend/get_translations') return Promise.resolve([]);
   calls.push(message);
   return loaded.then(() => ({resources}));
  }};
 const panel = new Panel();
 panel.hass = english;
 const mode = () => panel.shadowRoot.innerHTML.split('data-flow>')[1]
  .match(new RegExp(`data-entity="${id}"[\\s\\S]*?class="value">([^<]*)<`))?.[1];
 assert.equal(mode(), 'Heat');
 resolve();
 await loaded; await new Promise(r => setTimeout(r, 0));
 assert.equal(mode(), 'Heizen');
 // One call per language and category; the server language is needed to recognize renamed entities.
 assert.deepEqual(calls.map(({type, ...call}) => call), ['de', 'en'].flatMap(language => [
  {language, category:'entity', integration:['genesis_wp']},
  {language, category:'entity_component', integration:['binary_sensor']}]));
 panel.shadowRoot.listeners.change({target:{dataset:{language:''}, value:'en'}});
 assert.equal(mode(), 'Heat');
 delete globalThis.localStorage;
}
// DHF-TEST: genesis-wp-ha/requirement-27 genesis-wp-ha/ac-122
{
 const stored = new Map();
 globalThis.localStorage = {getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)};
 const settings = new Panel();
 const diagram = new (customElements.get('genesis-wp-drawing'))();
 diagram.dataset = {diagram:'internal_heat_pump',entry:hass.entry};
 const states = structuredClone(hass.states);
 const entities = structuredClone(hass.entities);
 for (const [register, state] of [['input_1', 'heat'], ['derived_condenser_flow', '20']]) {
   const id = entity(register);
   states[id].state = state;
   entities[id].disabled_by = null;
 }
 states[entity('derived_condenser_flow')].attributes.unit_of_measurement = 'L/min';
 const duration = () => Number(diagram.shadowRoot.innerHTML.match(
   /data-chevrons="condenser-out"[^>]*><path[^>]*><animateMotion dur="([0-9.]+)s"/,
 )?.[1]);
 settings.shadowRoot.querySelectorAll = selector => selector === '[data-diagram]' ? [diagram] : [];
 settings.route = {path:'/genesis-wp/internal_heat_pump'};
 const tab = path => {settings.route = {path:'/genesis-wp/'+path}; return settings.shadowRoot.innerHTML;};
 settings.hass = {...hass, states, entities, callService(){assert.fail('flow speed must not call a service');}};
 // DHF-TEST: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-265
 assert.deepEqual([...tab('').matchAll(/<button role="tab" data-tab="([^"]*)"/g)].at(-1)[1], 'settings');
 for (const path of ['', 'history', ...order.filter(present)]) assert.doesNotMatch(tab(path), /data-flow-speed|data-language|<genesis-wp-settings/, path);
 assert.match(tab('settings'), /<select data-language>[^]*data-flow-speed[^]*Saved in this browser only[^]*<genesis-wp-settings data-settings="/);
 assert.match(settings.shadowRoot.innerHTML, /data-tab="settings" aria-selected="true"/);
 assert.match(settings.shadowRoot.innerHTML, /<input type="range" data-flow-speed min="0.02" max="1" step="0.01" value="0.16">/);
 assert.equal(duration(), 31.25);
 settings.shadowRoot.listeners.input({target:{dataset:{flowSpeed:''},value:'0.42'}});
 assert.ok(Math.abs(duration() - 11.9047619048) < 0.0001);
 const restored = new Panel();
 restored.route = {path:'/genesis-wp/settings'};
 restored.hass = hass;
 assert.match(restored.shadowRoot.innerHTML, /data-flow-speed[^>]*value="0.42"/);
 globalThis.localStorage = {getItem(){throw new Error('denied');},setItem(){throw new Error('denied');}};
 const privatePanel = new Panel();
 privatePanel.route = {path:'/genesis-wp/settings'};
 privatePanel.hass = hass;
 assert.match(privatePanel.shadowRoot.innerHTML, /data-flow-speed[^>]*value="0.16"/);
 settings.shadowRoot.listeners.input({target:{dataset:{flowSpeed:''},value:'0.7'}});
 assert.ok(Math.abs(duration() - 7.1428571429) < 0.0001);
 delete globalThis.localStorage;
}

// DHF-TEST: genesis-wp-ha/requirement-35 genesis-wp-ha/ac-183
{
 const [childId] = device('internal_heat_pump');
 const parent = 'heat-pump-parent';
 const id = 'sensor.renamed_diagnostic';
 const card = new (customElements.get('genesis-wp-drawing'))();
 p.shadowRoot.querySelectorAll = selector => {
  if (selector !== '[data-diagram]') return [];
  const diagram = html().match(/data-diagram="([^"]+)" data-entry="([^"]+)"/);
  if (!diagram) return [];
  card.dataset = {diagram: diagram[1], entry: diagram[2]};
  return [card];
 };
 p.hass = {...hass,
  devices: {...hass.devices, [childId]: {...hass.devices[childId], parent_device_id: parent}},
  entities: {...hass.entities, [id]: {device_id: parent, entity_category: 'diagnostic'}},
  states: {...hass.states, [id]: {state: '2', attributes: {genesis_wp_diagnostic: 'disabled_entities'}}},
 };
 p.route = {path: '/genesis-wp/internal_heat_pump'};
 assert.match(card.shadowRoot.innerHTML, /2 entities disabled \u2014 enable them in Settings \u2192 Entities/);
}

// DHF-TEST: genesis-wp-ha/requirement-35 genesis-wp-ha/ac-197
{
 globalThis.preUpgrade = {panel: {}, hass, narrow: false, route: {prefix: '/genesis-wp', path: '/genesis-wp'}};
 const early = new Panel();
 globalThis.preUpgrade = undefined;
 for (const key of ['panel', 'hass', 'narrow', 'route']) assert.ok(!Object.hasOwn(early, key), key);
 assert.match(early.shadowRoot.innerHTML, /data-section="internal_heat_pump"/);
}


// DHF-TEST: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
{
 const panel = new Panel();
 panel.hass = german.hass;
 assert.match(panel.shadowRoot.innerHTML, /class="state">Warmwasser/);
 for (const route of order) {
   panel.route = {path:'/genesis-wp/'+route};
   german.check(panel.shadowRoot.innerHTML);
 }
 assert.equal(german.seen.size, 15, [...german.seen].join(', '));
}
const readingRow=(out,id)=>out.split('<div class="reading').slice(1).map(r=>r.split('</div>')[0]).filter(r=>r.includes(`data-entity="${id}"`));
const rowValue=r=>r.match(/class="value">([^<]*)</)[1];
const everyView=panel=>['',...order].map(section=>{panel.route={path:'/genesis-wp/'+section};return panel.shadowRoot.innerHTML;});
// DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-236
{
 const estimated=new Set(), numeric=new Set();
 const states=Object.fromEntries(Object.entries(hass.states).map(([id,s])=>{
  if (id.startsWith('binary_sensor.')||s.attributes.device_class==='enum'||s.attributes.curve) return [id,s];
  numeric.add(id);
  if (s.attributes.origin==='estimated') estimated.add(id);
  return [id,{...s,state:'12.5'}];
 }));
 assert.ok(estimated.has(entity('derived_heat_to_rooms')));
 assert.ok(estimated.has(entity('derived_hc2_room_set_point')));
 const panel=new Panel(); panel.hass={...hass,states};
 const seen=new Set();
 for (const out of everyView(panel)) for (const id of Object.keys(states)) for (const r of readingRow(out,id)) {
  assert.equal(rowValue(r).startsWith('\u2248 '),estimated.has(id),`${id}: ${rowValue(r)}`);
  seen.add(id);
 }
 for (const id of estimated) {
  const register=states[id].attributes.register;
  // The drawing holds the estimates placed on it; every other one is listed.
  if (!['derived_condenser_flow','derived_brine_flow','derived_hc2_return','derived_hc2_flow'].includes(register)) assert.ok(seen.has(id),register);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-237
for (const [language,texts] of [
 ['en',{derived_heat_to_rooms:'Estimated from the condenser heat and the change of the buffer tank temperature.',
  derived_running_hours_today:'Compressor running time since midnight, including the run in progress.'}],
 ['de',{derived_heat_to_rooms:'Gesch\u00e4tzt aus der Kondensatorw\u00e4rme und der \u00c4nderung der Speichertemperatur.',
  derived_running_hours_today:'Laufzeit des Verdichters seit Mitternacht, einschliesslich des aktuellen Laufs.'}],
]) {
 const panel=new Panel(); panel.hass={...hass,language};
 const out=everyView(panel).join('');
 for (const [register,text] of Object.entries(texts)) {
  const rows=readingRow(out,entity(register));
  assert.ok(rows.length,register);
  for (const r of rows) assert.ok(r.match(/title="([^"]*)"/)[1].endsWith('\n'+text),register);
 }
 // A measured value keeps a plain name tooltip.
 for (const r of readingRow(out,entity('input_13'))) assert.doesNotMatch(r.match(/title="([^"]*)"/)[1],/\n/);
}
// DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-238
// DHF-TEST: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-239
for (const [language,text] of [['en','No completed run yet'],['de','Noch kein abgeschlossener Lauf']]) {
 const id=entity('derived_last_run_length');
 for (const state of ['unknown','unavailable']) for (const reason_code of ['no_completed_run',undefined]) {
  const attributes={...hass.states[id].attributes,reason_code};
  const panel=new Panel();
  panel.hass={...hass,language,localize:key=>'HA '+key,states:{...hass.states,[id]:{state,attributes}}};
  panel.route={path:'/genesis-wp/internal_heat_pump'};
  const [row]=readingRow(panel.shadowRoot.innerHTML,id);
  assert.equal(rowValue(row),reason_code?text:'HA state.default.'+state);
 }
}
// DHF-TEST: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-242
{
 const id=entity('derived_buffer_judgement');
 assert.ok(id);
 const panel=new Panel(); panel.hass={...hass,language:'en'}; panel.route={path:'/genesis-wp/internal_heat_pump'};
 const out=panel.shadowRoot.innerHTML;
 assert.equal(readingRow(out,id).length,1);
 assert.equal(readingRow(out.split('>Measurements<')[1].split('</ha-card>')[0],id).length,1);
}
console.log("HARNESS-COMPLETE");
