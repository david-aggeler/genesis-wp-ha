// DHF-REQ: genesis-wp-ha/requirement-21
// Presentation only: register attributes identify entities; no transport or decoding.
// Styling follows the Home Assistant design guidelines: type, spacing and color come from
// theme tokens (--ha-font-size-*, --ha-space-*, theme color variables), never fixed values.
import { patch, debug } from './patch.js';
import { basisText, enumLabel, ensureTranslations, language, missingText, reasonText, shortLabel, stateText, translatedName } from './labels.js';
import { diagramRegisters, FLOW_SPEED, GenesisWpDeviceCard, normalizeFlowSpeed, temperatureColor, toCelsius } from './genesis-wp-device-card.js';
import { GenesisWpHeatingCurveCard } from './genesis-wp-heating-curve-card.js';
import { GenesisWpPumpCard } from './genesis-wp-pump-card.js';
import { GenesisWpOverview } from './genesis-wp-overview.js';
import { GenesisWpSettings } from './genesis-wp-settings.js';

// DHF-REQ: genesis-wp-ha/requirement-15
const SECTIONS=['internal_heat_pump','heating_system','additional_heating_circuits','external_heater','buffer_tank','hot_water','cooling','pool','ksm','electric_meter_and_energy','controller'];
// DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-253
// The energy flow, the drawing and the History tab show the buffer tank; it gets no tab or tile.
// The Alarms tab takes the place of the refrigerant safety module, which is a section in it (ac-254).
const TAB_OF={buffer_tank:null,ksm:'alarms'};
const ICONS={internal_heat_pump:'heat-pump',heating_system:'radiator',additional_heating_circuits:'radiator',external_heater:'water-boiler',hot_water:'water-boiler',cooling:'snowflake',pool:'pool',alarms:'alert',electric_meter_and_energy:'meter-electric',controller:'chip'};
// Key readings per section, as [register, tone]. Tone picks a theme state color.
// DHF-REQ: genesis-wp-ha/requirement-36
const KEYS={internal_heat_pump:[['input_54'],['input_9','heat'],['input_10','cool'],['input_11','cool']],
 heating_system:[['holding_5','','room_set_point'],['input_12','heat'],['input_18']],
 additional_heating_circuits:[['derived_hc2_room_set_point','','estimated_room'],['input_40','heat'],['input_147']],
 hot_water:[['input_15','heat'],['input_17']],cooling:[['input_106','cool']],
 pool:[['input_119','heat'],['input_120']],controller:[['input_13','cool'],['input_157'],['input_158']]};
// DHF-REQ: genesis-wp-ha/requirement-25
// Only the Heat pump tab draws: its one full-plant drawing (requirement-24). The heating tabs
// head with their circuit's heating curve; every other tab is a plain parameter list.
const DIAGRAMS=['internal_heat_pump'];
// Per heating tab, the registers behind the curve's extra elements (genesis-wp interface_spec-6,
// "Heating circuits HC1 and HC2"): supply limits, heating limit (Heizgrenze), measured supply.
const CURVE_EXTRAS={heating_system:{min:'holding_4',max:'holding_3',stop:'holding_16',measured:'input_12'},
 additional_heating_circuits:{min:'holding_107',max:'holding_108',stop:'holding_16',measured:'input_40'}};
// Energy flow on the overview: ground -> heat pump -> buffer -> house. Each node is
// [name, icon, readings as [register, tone, label key]]; each pipe after a node is colored by
// the measured temperature of its register on the shared 0..45 C scale.
const FLOW=[['ground','earth',[['input_10','cool'],['input_11','cool'],['derived_brine_temperature_difference'],['derived_ground_heat']],'input_10'],
 ['heat_pump','heat-pump',[['input_54'],['input_157'],['input_158'],['derived_metered_power']],'input_9'],
 ['buffer_tank','storage-tank',[['input_41','heat']],'input_12'],
 ['house','home-thermometer',[['input_12','heat','supply_hc1'],['input_40','heat','supply_hc2'],['input_13','cool']]]];
const LANGUAGE_STORAGE = 'genesis_wp.panel_language';
const LANGUAGES = {profile:'Profile', en:'English', de:'Deutsch'};
const panelLanguage = value => Object.hasOwn(LANGUAGES, value) ? value : 'profile';
const FLOW_SPEED_STORAGE = 'genesis_wp_flow_speed';
// UI strings and short labels. English is the fallback for every language.
// DHF-REQ: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-200
// DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-208
const TEXT={
 en:{title:'Heat pump',overview:'Overview',history:'History',energy_flow:'Energy flow',ground:'Ground loop',heat_pump:'Heat pump',buffer_tank:'Buffer tank',house:'House',
  supply_hc1:'Circuit 1 supply',supply_hc2:'Circuit 2 supply',heating_curve:'Heating curve {n}',
  room_set_point:'Room set point',estimated_room:'Room set point (estimated ±1 K)',
  compressor:'Compressor',heating_system:'Heating system',measurements:'Measurements',more_values:'More values',status:'Status',alarms:'Alarms',settings:'Limits and settings',flow_speed:'Flow animation speed',active:'{n} active',unavailable:'Unavailable',
  alarms_ok:'No active alarms',not_active:'Not active',signals_on:'{n} on',scroll:'Scroll sideways for the full diagram',no_data:'No data',without_data:'{n} without data',alarms_blind:'No alarm data',since:'since {n}',since_note:'A Home Assistant restart resets this time.',alarm_active:'Alarm active',values:'{n} values',entry:'Plant',language:'Language',settings_tab:'Settings',display:'Display',display_note:'Saved in this browser only.',
  cooling_runs:'Cooling running',cooling_idle:'Cooling not running',cooling_off:'Cooling off',passive_enabled:'Passive cooling enabled',floor_supply:'Floor supply',target:'Target',
  section:{internal_heat_pump:'Heat pump',heating_system:'Circuit 1',additional_heating_circuits:'Circuit 2',external_heater:'External heater',
   hot_water:'Hot water',cooling:'Cooling',pool:'Pool',alarms:'Alarms',ksm:'Refrigerant safety (KSM)',electric_meter_and_energy:'Energy',controller:'Controller'}},
 de:{title:'W\u00e4rmepumpe',overview:'\u00dcbersicht',history:'Verlauf',energy_flow:'Energiefluss',ground:'Erdsonde',heat_pump:'W\u00e4rmepumpe',buffer_tank:'Pufferspeicher',house:'Haus',
  supply_hc1:'Vorlauf Heizkreis 1',supply_hc2:'Vorlauf Heizkreis 2',heating_curve:'Heizkurve {n}',
  room_set_point:'Raumsolltemperatur',estimated_room:'Raumsolltemperatur (geschätzt ±1 K)',
  compressor:'Verdichter',heating_system:'Heizungsanlage',measurements:'Messwerte',more_values:'Weitere Werte',status:'Status',alarms:'Alarme',settings:'Grenzen und Einstellungen',flow_speed:'Geschwindigkeit der Flussanimation',active:'{n} aktiv',unavailable:'Nicht verfügbar',
  alarms_ok:'Keine aktiven Alarme',not_active:'Nicht aktiv',signals_on:'{n} ein',scroll:'Seitlich scrollen f\u00fcr das ganze Schema',no_data:'Keine Daten',without_data:'{n} ohne Daten',alarms_blind:'Keine Alarmdaten',since:'seit {n}',since_note:'Ein Neustart von Home Assistant setzt diese Zeit zurück.',alarm_active:'Alarm aktiv',values:'{n} Werte',entry:'Anlage',language:'Sprache',settings_tab:'Einstellungen',display:'Anzeige',display_note:'Nur in diesem Browser gespeichert.',
  cooling_runs:'Kühlung läuft',cooling_idle:'Kühlung läuft nicht',cooling_off:'Kühlung aus',passive_enabled:'Passivkühlung freigegeben',floor_supply:'Bodenvorlauf',target:'Soll',
  section:{internal_heat_pump:'W\u00e4rmepumpe',heating_system:'Heizkreis 1',additional_heating_circuits:'Heizkreis 2',external_heater:'Externer Zusatzheizer',
   hot_water:'Warmwasser',cooling:'K\u00fchlung',pool:'Pool',alarms:'Alarme',ksm:'Kältemittel-Sicherheitsmodul (KSM)',electric_meter_and_energy:'Energie',controller:'Regler'}},
};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-254
// The library's group decides what is an alarm; alarm limits are settings and stay in their section.
const alarm=e=>['alarms','ksm'].includes(e.state.attributes.group)&&!/^(holding|coil)_/.test(e.register);
const alarmState=e=>e.id.startsWith('binary_sensor.')?{on:'active',off:'inactive'}[e.state.state]
 :e.state.attributes.group==='alarms'&&e.state.state!==''&&Number.isFinite(Number(e.state.state))?(Number(e.state.state)>0?'active':'inactive'):undefined;
// The KSM fan test is a status value in the ksm group; every other alarm item has a light.
const LIGHT_TEXT={active:'alarm_active',nodata:'no_data',ok:'not_active'};
const light=e=>e.state.attributes.device_class==='enum'?undefined:{active:'active',inactive:'ok'}[alarmState(e)]||'nodata';
const worst=lights=>['active','nodata'].find(l=>lights.includes(l))||'ok';
const lamp=l=>`<i class="light ${l}" aria-hidden="true"></i>`;
const activeAlarms=entities=>entities.filter(e=>alarm(e)&&alarmState(e)==='active').length;
// DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-250
const curvePoint=e=>/selected_heat_curve$|heat_curve_(x_coordinate|y)_\d|curve_y_coordinate_\d_mix_valve_1$/.test(e.translationKey||'');
const CSS=`
:host{display:block;min-height:100vh;background:var(--primary-background-color);color:var(--primary-text-color);font-size:var(--ha-font-size-m);font-family:var(--ha-font-family-body,inherit)}
*{box-sizing:border-box}
.toolbar{display:flex;align-items:center;gap:var(--ha-space-2);min-height:var(--header-height);padding:0 var(--ha-space-3);background:var(--app-header-background-color);color:var(--app-header-text-color,var(--text-primary-color));border-bottom:var(--app-header-border-bottom,none)}
.toolbar .name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--ha-font-size-xl);font-weight:var(--ha-font-weight-normal)}
.toolbar select{min-width:0;max-width:50%;text-overflow:ellipsis;font:inherit;font-size:var(--ha-font-size-m);color:inherit;background:transparent;border:1px solid currentColor;border-radius:var(--ha-border-radius-sm,4px);padding:var(--ha-space-1) var(--ha-space-2)}
.toolbar option{color:var(--primary-text-color);background:var(--card-background-color)}
.tabs{display:flex;flex-wrap:wrap;gap:0 var(--ha-space-1);padding:0 var(--ha-space-2);background:var(--app-header-background-color);color:var(--app-header-text-color,var(--text-primary-color))}
.tabs button{padding:var(--ha-space-3) var(--ha-space-3);border-bottom:2px solid transparent;font-size:var(--ha-font-size-m);opacity:.8}
.tabs [aria-selected=true]{opacity:1;border-bottom-color:currentColor;font-weight:var(--ha-font-weight-medium)}
main{container-type:inline-size;max-width:1280px;margin:0 auto;padding:var(--ha-space-4)}
main.wide{max-width:none}
button{color:inherit;background:transparent;border:0;padding:0;cursor:pointer;font:inherit}
ha-card{display:block;padding:var(--ha-space-4);margin-bottom:var(--ha-space-4)}
h2{margin:0 0 var(--ha-space-3);font-size:var(--ha-font-size-l);font-weight:var(--ha-font-weight-medium)}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:var(--ha-space-4);align-items:start}
.tiles ha-card{margin:0}
.display label{display:flex;align-items:center;justify-content:space-between;gap:var(--ha-space-3);max-width:480px;min-height:40px}
.display select{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:var(--ha-border-radius-sm,4px);padding:var(--ha-space-1) var(--ha-space-2);width:200px}
.display input{width:200px}
.tile-head{display:flex;align-items:center;gap:var(--ha-space-2);width:100%;text-align:left;font-size:var(--ha-font-size-l);font-weight:var(--ha-font-weight-medium);margin-bottom:var(--ha-space-2)}
.tile-head ha-icon{color:var(--state-icon-color)}
.readings{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:var(--ha-space-1) var(--ha-space-3)}
.reading{display:flex;flex-direction:column;min-width:0;padding:var(--ha-space-1) var(--ha-space-2);margin:0 calc(-1 * var(--ha-space-2));border-radius:var(--ha-border-radius-sm,4px);cursor:pointer}
.reading:hover{background:var(--secondary-background-color)}
.label{font-size:var(--ha-font-size-s);color:var(--secondary-text-color);overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
.value{font-size:var(--ha-font-size-l);font-weight:var(--ha-font-weight-medium);overflow-wrap:anywhere}
.key .value{font-size:var(--ha-font-size-xl)}
.missing .value{font-size:var(--ha-font-size-m);font-weight:var(--ha-font-weight-normal)}
.heat .value{color:var(--state-climate-heat-color)}
.cool .value{color:var(--state-climate-cool-color)}
.state{font-size:var(--ha-font-size-s);color:var(--secondary-text-color);margin-top:var(--ha-space-2)}
.badge{color:var(--error-color);font-weight:var(--ha-font-weight-medium)}
.flow{display:flex;align-items:stretch}
.node{flex:1;min-width:0;border:1px solid var(--divider-color);border-radius:var(--ha-card-border-radius,12px);padding:var(--ha-space-3)}
.node h3{display:flex;align-items:center;gap:var(--ha-space-2);margin:0 0 var(--ha-space-2);font-size:var(--ha-font-size-m);font-weight:var(--ha-font-weight-medium);color:var(--secondary-text-color)}
.node h3 ha-icon{color:var(--state-icon-color)}
.node .readings{grid-template-columns:1fr}
.pipe{flex:0 0 var(--ha-space-8,32px);align-self:center;height:var(--ha-space-2);border-radius:var(--ha-space-1);background:var(--pipe)}
.head{display:grid;grid-template-columns:minmax(0,2fr) minmax(220px,1fr);gap:var(--ha-space-4);align-items:start}
.head ha-card{margin:0}
.head.single,.head.stacked{grid-template-columns:minmax(0,1fr)}
.head.curve{grid-template-columns:minmax(0,720px) minmax(220px,1fr)}
.head .readings{grid-template-columns:repeat(auto-fill,minmax(min(100%,130px),1fr))}
.diagram{overflow-x:auto}
.diagram .hint{display:none;font-size:var(--ha-font-size-s);color:var(--secondary-text-color);margin-bottom:var(--ha-space-2)}
.diagram genesis-wp-drawing{display:block}
.diagram.overflow .hint{display:block}
.head .curves{margin:0}
.graphics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:var(--ha-space-4);align-items:start;min-width:0}
.graphics:has(>:only-child){max-width:720px}
.groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:0 var(--ha-space-4);margin-top:var(--ha-space-4)}
.curves{max-width:720px;margin-top:var(--ha-space-4)}
main.lights{max-width:1500px}
.summary{display:flex;align-items:center;gap:var(--ha-space-3);margin-bottom:var(--ha-space-4);font-size:var(--ha-font-size-2xl);font-weight:var(--ha-font-weight-medium)}
.parts{columns:3 340px;column-gap:var(--ha-space-4)}
.parts ha-card{break-inside:avoid}
.lights h2{display:flex;align-items:center;gap:var(--ha-space-3);margin:0 0 var(--ha-space-2);padding-bottom:var(--ha-space-3);border-bottom:1px solid var(--divider-color);font-size:var(--ha-font-size-xl)}
.alarm{display:grid;grid-template-columns:16px minmax(0,1fr) auto;gap:var(--ha-space-3);align-items:center;min-height:26px;padding:3px 0;border-radius:var(--ha-border-radius-sm,4px);cursor:pointer;font-size:var(--ha-font-size-s);overflow-wrap:anywhere}
.alarm:hover{background:var(--secondary-background-color)}
.alarm.loud{font-size:var(--ha-font-size-m);font-weight:var(--ha-font-weight-medium)}
.alarm .name{grid-column:2}
.alarm .value{font:inherit}
.since{font-size:var(--ha-font-size-s);font-weight:var(--ha-font-weight-normal);color:var(--secondary-text-color)}
.legend{display:flex;flex-wrap:wrap;gap:var(--ha-space-1) var(--ha-space-4);font-size:var(--ha-font-size-s);color:var(--secondary-text-color)}
.legend span{display:flex;align-items:center;gap:var(--ha-space-2)}
.light{flex:none;justify-self:center;width:10px;height:10px;border-radius:50%;background:var(--success-color)}
.light.off{background:none;border:2px solid var(--disabled-text-color,var(--secondary-text-color))}
.light.nodata{background:none;border:3px solid var(--warning-color)}
.light.active{border-radius:0;background:var(--error-color);clip-path:polygon(50% 0,100% 100%,0 100%);transform:scale(1.4)}
h2 .light{width:16px;height:16px}
.cooling h2{display:flex;align-items:center;gap:var(--ha-space-3);font-size:var(--ha-font-size-2xl)}
.cooling h2 .now{cursor:pointer}
.cooling h2 .mode{margin-inline-start:auto;font-size:var(--ha-font-size-m);font-weight:var(--ha-font-weight-normal);color:var(--secondary-text-color);cursor:pointer}
.check{display:grid;grid-template-columns:16px minmax(0,1fr) auto;gap:var(--ha-space-3);align-items:center;min-height:36px;border-radius:var(--ha-border-radius-sm,4px);cursor:pointer}
.check>span:not(.value){min-width:0;overflow-wrap:anywhere;hyphens:auto}
.check.plain{grid-template-columns:minmax(0,1fr) auto}
.check:hover{background:var(--secondary-background-color)}
.gauge{margin-top:var(--ha-space-3);margin-inline-start:calc(16px + var(--ha-space-3))}
.gauge .ends{display:flex;justify-content:space-between;gap:var(--ha-space-3)}
.gauge .end{cursor:pointer}.gauge .end:last-child{text-align:end}
.track{position:relative;height:8px;margin:var(--ha-space-2) 0 var(--ha-space-1);border-radius:4px;background:var(--divider-color)}
.track .fill{position:absolute;inset:0 auto 0 0;width:var(--at);border-radius:4px;background:var(--tone)}
.track .mark{position:absolute;top:-4px;bottom:-4px;left:calc(var(--at) - 1px);width:3px;border-radius:2px;background:var(--primary-text-color)}
.scale{display:flex;justify-content:space-between;font-size:var(--ha-font-size-s);color:var(--secondary-text-color)}
.summary .light{width:26px;height:26px}
.summary .light.active{transform:none}
[role=button]:focus-visible,button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
/* The panel's width, not the window's: Home Assistant's sidebar takes its share (issue-49). */
@container (max-width:870px){.head,.head.curve{grid-template-columns:minmax(0,1fr)}.flow{flex-direction:column}.pipe{flex-basis:var(--ha-space-6,24px);width:var(--ha-space-2);height:auto}}
`;
export class GenesisWpPanel extends HTMLElement {
 _rerender=()=>this._render();
 constructor(){
  super();this.attachShadow({mode:'open'});
  this.shadowRoot.addEventListener('click',e=>this._activate(e));
  // DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-212
  try { this._language = panelLanguage(globalThis.localStorage?.getItem(LANGUAGE_STORAGE)); }
  catch {
   this._language = 'profile';
   debug('Cannot read panel language, using Profile');
  }
  this.shadowRoot.addEventListener('change', ({target}) => {
   if (target?.dataset?.entry !== undefined) this._selectEntry(target.value);
   if (target?.dataset?.language !== undefined) {
    this._language = panelLanguage(target.value);
    try { globalThis.localStorage?.setItem(LANGUAGE_STORAGE, this._language); }
    catch { debug('Cannot save panel language, using in-memory selection'); }
    this._render();
   }
  });
  this.shadowRoot.addEventListener('input', e => {
   if (e.target?.dataset && 'flowSpeed' in e.target.dataset) this._setFlowSpeed(e.target.value);
  });
  try { this._flowSpeed = normalizeFlowSpeed(globalThis.localStorage?.getItem(FLOW_SPEED_STORAGE)); }
  catch { this._flowSpeed = FLOW_SPEED.default; }
  this.shadowRoot.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.closest?.('[data-entity],[data-section],[data-tab]')){e.preventDefault();this._activate(e);}});
  try{this._entry=new URLSearchParams(globalThis.location?.search||'').get('entry')||undefined;}catch{this._entry=undefined;}
  // DHF-REQ: genesis-wp-ha/requirement-35 genesis-wp-ha/ac-197
  // Home Assistant can assign these while the entry module still awaits this view; the own data
  // properties would shadow the setters below, so re-assign them through the setters.
  for(const key of ['panel','hass','narrow','route']){if(Object.hasOwn(this,key)){const value=this[key];delete this[key];this[key]=value;}}
 }
 // DHF-REQ: genesis-wp-ha/requirement-27 genesis-wp-ha/ac-122
 _setFlowSpeed(value) {
  this._flowSpeed = normalizeFlowSpeed(value);
  try { globalThis.localStorage?.setItem(FLOW_SPEED_STORAGE, String(this._flowSpeed)); } catch {}
  this._render();
 }
 set hass(v){this._hass=v;this._loadTitles();this._render();}
 set route(v){this._section=v?.path?.split('/').filter(Boolean).filter(p=>p!=='genesis-wp')[0];debug('route',v?.prefix,v?.path,'->',this._section||'overview');this._render();}
 set panel(v){this._panel=v;}
 set narrow(v){this._narrow=Boolean(v);this.toggleAttribute?.('narrow',this._narrow);this._render();}
 _t(key,n){const lang=language(this._hass, this._language);const pick=t=>key.split('.').reduce((o,k)=>o?.[k],t);
  const s=pick(TEXT[lang])??pick(TEXT.en);return n===undefined?s:String(s).replace('{n}',n);}
 _activate(event){const target=event.target?.closest?.('[data-entity],[data-section],[data-tab]');
  if(!target){if(event.type==='click')debug('click without target',event.target?.nodeName,event.target?.className);return;}
  debug('activate',event.type,{...target.dataset});
  if(target.dataset.entity){event.preventDefault?.();this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:target.dataset.entity},bubbles:true,composed:true}));}
  else {this._section=target.dataset.section??target.dataset.tab??undefined;if(this._section==='')this._section=undefined;this._navigate();this._render();}
 }
 // The URL is the source of truth for the selected tab: HA sets route again after load and on
 // location updates, and route would otherwise reset a tab chosen only in memory.
 _navigate(){try{const url=new URL(globalThis.location.href);
  url.pathname='/'+(this._panel?.url_path||'genesis-wp')+(this._section?'/'+this._section:'');
  if(url.href===globalThis.location.href)return;
  globalThis.history.pushState(null,'',url);
  globalThis.dispatchEvent(new CustomEvent('location-changed',{detail:{replace:false}}));}catch{}}
 _selectEntry(entry){this._entry=entry||undefined;
  try{const url=new URL(globalThis.location.href);url.searchParams.set('entry',entry);globalThis.history.replaceState(globalThis.history.state,'',url);}catch{}
  this._render();}
 // Config entry titles for the selector; the device registry alone does not carry them.
 _loadTitles(){if(this._titles||this._titlesPending||!this._hass?.callWS)return;this._titlesPending=true;
  this._hass.callWS({type:'config_entries/get',domain:'genesis_wp'}).then(list=>{this._titles=Object.fromEntries((list||[]).map(e=>[e.entry_id,e.title]));this._render();}).catch(()=>{this._titles={};});}
 _entries(devices){const out=[];for(const [,d] of devices)for(const [dom,id] of d.identifiers||[]){if(dom!=='genesis_wp')continue;const c=SECTIONS.find(c=>id.endsWith('_'+c));if(c){const e=id.slice(0,-c.length-1);if(!out.includes(e))out.push(e);}}return out;}
 _data(){const devices=Object.entries(this._hass.devices||{});const entries=this._entries(devices);
  const entry=entries.includes(this._entry)?this._entry:entries[0];
  const sections=SECTIONS.flatMap(category=>{const found=devices.find(([,d])=>(d.identifiers||[]).some(([dom,id])=>dom==='genesis_wp'&&id===`${entry}_${category}`));return found?[{category,id:found[0],device:found[1],icon:ICONS[category]}]:[];});
  const entities=Object.entries(this._hass.entities||{}).flatMap(([id,e])=>{const state=this._hass.states[id];return !e.disabled_by&&state?.attributes.register&&sections.some(s=>s.id===e.device_id)?[{id,state,register:state.attributes.register,deviceId:e.device_id,translationKey:e.translation_key}]:[];});
  const alarmSections=sections.filter(s=>entities.some(e=>e.deviceId===s.id&&alarm(e)));
  const tabs=SECTIONS.flatMap(c=>{const tab=c in TAB_OF?TAB_OF[c]:c;
   return tab==='alarms'?(alarmSections.length?[{category:tab,icon:ICONS[tab]}]:[]):sections.filter(s=>s.category===tab);});
  return {entries,entry,sections:tabs,alarmSections,entities};
 }
 // DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-244 genesis-wp-ha/ac-245
 _deviceName(e){const d=this._hass.devices[e.deviceId];return d?.name_by_user||d?.name;}
 _fullName(e){return translatedName(this._hass,e.id,e.state,this._deviceName(e),this._language)||e.state.attributes.friendly_name||e.id;}
 _name(e){return shortLabel(this._hass,e.register,this._fullName(e),this._deviceName(e),this._language);}
 _value(e){const s=e.state;
  // DHF-REQ: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-238 genesis-wp-ha/ac-239
  if(['unavailable','unknown'].includes(s.state))return reasonText(this._hass,s,this._language)||missingText(this._hass,s.state,this._language);
  if(s.attributes.device_class==='enum')return enumLabel(this._hass,{...s,entity_id:e.id},s.state,this._language);
  return stateText(this._hass,e.id,s,this._language);}
 // DHF-REQ: genesis-wp-ha/requirement-40 genesis-wp-ha/ac-237
 // One tooltip per row: the full name, then what a derived value is based on.
 _row(e,tone='',key=false,label){const basis=basisText(this._hass,e.state,this._language);
  const title=[this._fullName(e),basis].filter(Boolean).join('\n');
  const missing=['unavailable','unknown'].includes(e.state.state);
  return `<div class="reading${key?' key':''}${missing?' missing':''}${tone?' '+tone:''}" title="${esc(title)}" data-entity="${esc(e.id)}" role="button" tabindex="0"><span class="label">${esc(label?this._t(label):this._name(e))}</span><span class="value">${esc(this._value(e))}</span></div>`;}
 _keys(list,entities,key=false){return list.flatMap(([r,tone,label])=>{const e=entities.find(e=>e.register===r);return e?[this._row(e,tone,key,label)]:[];}).join('');}
 _sectionName(s){return s.device?.name_by_user||this._t('section.'+s.category)||s.device?.name||s.category;}
 _alarmLine(own){const on=activeAlarms(own);
  return `<div class="state">${on?`<span class="badge">${esc(this._t('active',on))}</span>`:esc(this._t('alarms_ok'))}</div>`;}
 _overview(sections,entities){
  const pipe=r=>{const e=entities.find(e=>e.register===r);const c=e?toCelsius(e.state.state,e.state.attributes.unit_of_measurement):null;
   return `<div class="pipe" aria-hidden="true" style="--pipe:${c===null?'var(--divider-color)':temperatureColor(c)}"></div>`;};
  const shown=FLOW.map(([name,icon,keys,next])=>[name,icon,this._keys(keys,entities,true),next]).filter(([,,html])=>html);
  const nodes=shown.map(([name,icon,html,next],i)=>`<div class="node" data-node="${name}"><h3><ha-icon icon="mdi:${icon}"></ha-icon>${esc(this._t(name))}</h3><div class="readings">${html}</div></div>${i<shown.length-1?pipe(next):''}`).join('');
  const mode=entities.find(e=>e.register==='input_1');
  const flow=nodes?`<ha-card data-flow><h2>${esc(this._t('energy_flow'))}</h2>${mode?`<div class="readings">${this._row(mode)}</div>`:''}<div class="flow">${nodes}</div></ha-card>`:'';
  const inFlow=new Set(FLOW.flatMap(([,,k])=>k.map(([r])=>r)));
  // DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-82
  // The energy flow shows the controller's key values, so the controller has a tab but no tile.
  const tiles=sections.filter(s=>s.category!=='controller').map(s=>{const own=entities.filter(e=>s.category==='alarms'?alarm(e):e.deviceId===s.id&&!alarm(e));let keys=this._keys((KEYS[s.category]||[]).filter(([r])=>!inFlow.has(r)),entities);
   let state=s.category==='alarms'?this._alarmLine(own):s.category==='internal_heat_pump'&&mode?`<div class="state">${esc(this._value(mode))}</div>`:'';
   // Never an empty tile: fall back to the section's own key readings, then to its binary signals.
   if(!keys&&!state)keys=this._keys(KEYS[s.category]||[],entities);
   // DHF-REQ: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-206
   if(!keys&&!state){
    // State signals only: coil-backed binary sensors are enable settings, not activity (issue-42).
    // DHF-REQ: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-226
    const bits=own.filter(e=>e.id.startsWith('binary_sensor.')&&e.register.startsWith('dinput_'));
    const on=bits.filter(e=>e.state.state==='on').length;
    const summary=on?this._t('signals_on',on):this._t(bits.some(e=>e.state.state==='off')?'not_active':'unavailable');
    state=`<div class="state">${esc(summary)}</div>`;
   }
   return `<ha-card data-tile="${s.category}"><button class="tile-head" data-section="${s.category}"><ha-icon icon="mdi:${s.icon}"></ha-icon><span>${esc(this._sectionName(s))}</span></button>${keys?`<div class="readings">${keys}</div>`:''}${state}</ha-card>`;}).join('');
  return `${flow}<div class="tiles">${tiles}</div>`;
 }
 // Last change of the state, with the date unless it was today. Empty when Home Assistant gives none.
 _since(e){const at=new Date(e.state.last_changed);if(Number.isNaN(at.getTime()))return '';
  const lang=language(this._hass,this._language),timeZone=this._hass.config?.time_zone,day={day:'numeric',month:'short',timeZone};
  const today=at.toLocaleDateString(lang,day)===new Date().toLocaleDateString(lang,day)&&Date.now()-at<864e5;
  return this._t('since',at.toLocaleString(lang,{hour:'2-digit',minute:'2-digit',timeZone,...(today?{}:day)}));}
 // One line per alarm: the light carries the state, words appear only for active and no-data alarms.
 _alarmRow(e){const l=light(e),name=this._name(e),value=l?this._t(LIGHT_TEXT[l]):this._value(e);
  const since=l==='active'?this._since(e):'',note=since||(l==='nodata'?value:'');
  const title=[`${this._fullName(e)}: ${value}`,since&&this._t('since_note')].filter(Boolean).join('\n');
  return `<div data-entity="${esc(e.id)}" class="alarm${l&&l!=='ok'?' loud':''}" role="button" tabindex="0" title="${esc(title)}" aria-label="${esc([`${name}: ${value}`,since].filter(Boolean).join(', '))}">${l?lamp(l):''}<span class="name">${esc(name)}${l?'':': '}</span>${l?(note?`<span class="since">${esc(note)}</span>`:''):`<span class="value">${esc(value)}</span>`}</div>`;}
 _alarms(alarmSections,entities){
  const lights=entities.filter(alarm).map(light).filter(Boolean),count=l=>lights.filter(x=>x===l).length,on=count('active'),blind=count('nodata');
  const text=!on&&blind===lights.length?this._t('alarms_blind'):[on?this._t('active',on):this._t('alarms_ok'),blind?this._t('without_data',blind):''].filter(Boolean).join(', ');
  const parts=alarmSections.map(s=>{const own=entities.filter(e=>e.deviceId===s.id&&alarm(e));
   return `<ha-card data-alarms="${s.category}"><h2>${lamp(worst(own.map(light)))}${esc(this._sectionName(s))}</h2>${own.map(e=>this._alarmRow(e)).join('')}</ha-card>`;}).join('');
  const legend=['ok','nodata','active'].map(l=>`<span>${lamp(l)}${esc(this._t(LIGHT_TEXT[l]))}</span>`).join('');
  return `<div class="summary" role="status">${lamp(blind===lights.length?'nodata':worst(lights))}<span>${esc(text)}</span></div><div class="parts">${parts}</div><div class="legend">${legend}</div>`;}
 // DHF-REQ: genesis-wp-ha/requirement-44 genesis-wp-ha/ac-270 genesis-wp-ha/ac-271
 // Observed states only: why the controller cools or does not is not documented. Returns the card
 // and the registers it shows, or undefined for a plant without the passive cooling signal.
 _cooling(entities){
  const find=r=>entities.find(e=>e.register===r);
  const runs=find('dinput_245'),enabled=find('coil_33');
  if(!runs||!enabled)return undefined;
  const mode=find('holding_298'),demand=find('input_1'),shown=new Set(['dinput_245','coil_33']);
  const known=e=>!['unavailable','unknown'].includes(e.state.state);
  const open=e=>`title="${esc(this._fullName(e))}" data-entity="${esc(e.id)}" role="button" tabindex="0"`;
  const state=!known(runs)?'nodata':runs.state.state==='on'?'ok':'off';
  const text=state==='nodata'?this._value(runs):this._t(state==='ok'?'cooling_runs':enabled.state.state==='off'?'cooling_off':'cooling_idle');
  const check=(e,met,label=this._name(e))=>{shown.add(e.register);return `<div class="check" ${open(e)}>${lamp(!known(e)?'nodata':met?'ok':'off')}<span>${esc(label)}</span><span class="value">${esc(this._value(e))}</span></div>`;};
  // One temperature as a bar with a mark for its limit or target; without both numbers there is no bar.
  const gauge=(name,e,limit,low,high,label=e&&this._name(e),limitLabel=limit&&this._name(limit))=>{
   if(!e||!limit)return '';
   const c=x=>known(x)?toCelsius(x.state.state,x.state.attributes.unit_of_measurement):null,at=c(e),mark=c(limit);
   shown.add(limit.register);
   const end=(x,l)=>`<div class="end" ${open(x)}><div class="label">${esc(l)}</div><div class="value">${esc(this._value(x))}</div></div>`;
   const ends=`<div class="ends">${end(e,label)}${end(limit,limitLabel)}</div>`;
   if(at===null||mark===null)return `<div class="gauge" data-gauge="${name}">${ends}</div>`;
   const from=Math.min(low,Math.floor(Math.min(at,mark)/5)*5),to=Math.max(high,Math.ceil(Math.max(at,mark)/5)*5);
   const pos=x=>`--at:${((x-from)/(to-from)*100).toFixed(1)}%`;
   return `<div class="gauge" data-gauge="${name}">${ends}<div class="track" aria-hidden="true"><div class="fill" style="${pos(at)};--tone:${temperatureColor(at)}"></div><div class="mark" style="${pos(mark)}"></div></div><div class="scale" aria-hidden="true"><span>${from} °C</span><span>${to} °C</span></div></div>`;};
  const checks=check(enabled,enabled.state.state==='on',this._t('passive_enabled'))+(mode?check(mode,['cool','auto'].includes(mode.state.state)):'');
  // The minimum outdoor temperature applies to automatic operation only.
  const outdoor=mode?.state.state==='auto'?gauge('outdoor',find('input_13'),find('holding_303'),-10,35):'';
  const supply=state==='ok'?gauge('supply',find('input_40'),find('holding_302'),15,30,this._t('floor_supply'),this._t('target')):'';
  return {shown,html:`<ha-card class="cooling" data-cooling="${state}"><h2>${lamp(state)}<span class="now" ${open(runs)}>${esc(text)}</span>${demand?`<span class="mode" ${open(demand)}>${esc(this._value(demand))}</span>`:''}</h2>${checks}${supply}${outdoor}</ha-card>`};
 }
 _detail(selected,entities,entry,circuit1Tab){
  // DHF-REQ: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-255
  // Circuit 1 parameters belong on its tab, whichever device holds them. The charts replace the shared curve values.
  const circuit1=e=>e.state.attributes.group==='heating_circuit_1'||(e.state.attributes.group==='heating_system'&&curvePoint(e));
  const own=entities.filter(e=>!alarm(e)&&(selected.category==='heating_system'?circuit1(e):e.deviceId===selected.id&&!(circuit1Tab&&circuit1(e))));
  const circuit=['heating_system','additional_heating_circuits'].includes(selected.category);
  const curves=circuit?own.filter(e=>Array.isArray(e.state.attributes.curve)):[];
  // DHF-REQ: genesis-wp-ha/requirement-15 genesis-wp-ha/ac-207
  const isCompressor=e=>selected.category==='controller'&&e.state.attributes.group==='compressor';
  const compressor=own.filter(isCompressor);
  // DHF-REQ: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-214
  // Shared heating registers span devices. Only parameter placement follows the group.
  const isShared=e=>e.state.attributes.group==='heating_system'&&!circuit1(e);
  const shared=selected.category==='controller'?entities.filter(isShared):[];
  // DHF-REQ: genesis-wp-ha/requirement-25 genesis-wp-ha/ac-280
  // The card above the circuit's charts holds its key values; the lists below do not repeat them.
  const key=e=>circuit&&KEYS[selected.category].some(([r])=>r===e.register);
  const rows=own.filter(e=>!isCompressor(e)&&!isShared(e)&&!key(e)
   &&(!curves.length||!curvePoint(e)));
  // Derived values (requirement-26) are measurements too, with or without a unit.
  // DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-242
  const measured=e=>e.register.startsWith('derived_')||(e.register.startsWith('input_')&&e.state.attributes.unit_of_measurement);
  // DHF-REQ: genesis-wp-ha/requirement-21 genesis-wp-ha/ac-201
  const hasDiagram=DIAGRAMS.includes(selected.category);
  const positioned=hasDiagram?diagramRegisters(selected.category,entities):new Set();
  const cooling=selected.category==='cooling'?this._cooling(entities):undefined;
  const readings=rows.filter(e=>!positioned.has(e.register)&&!cooling?.shown.has(e.register));
  // The season integral has no documented meaning; it is listed with the settings, not as a status.
  const aside=e=>cooling&&e.register==='input_36';
  const groups=[['measurements',readings.filter(measured)],
   ['status',readings.filter(e=>!aside(e)&&(e.register.startsWith('dinput_')||(e.register.startsWith('input_')&&!measured(e))))],
   ['settings',rows.filter(e=>aside(e)||(/^(holding|coil)_/.test(e.register)&&!cooling?.shown.has(e.register)))]]
   // DHF-REQ: genesis-wp-ha/requirement-44 genesis-wp-ha/ac-271
   .filter(([,items])=>items.length);
  // What is left on a circuit tab is short, so it shares one card.
  if(circuit&&groups.length)groups.splice(0,groups.length,['more_values',groups.flatMap(([,items])=>items)]);
  if(compressor.length)groups.unshift(['compressor',compressor]);
  if(shared.length)groups.unshift(['heating_system',shared]);
  const keys=this._keys(KEYS[selected.category]||[],entities,true);
  const diagram=hasDiagram?`<ha-card class="diagram"><div class="hint">${esc(this._t('scroll'))} \u2192</div><genesis-wp-drawing data-diagram="${selected.category}" data-entry="${esc(entry)}"></genesis-wp-drawing></ha-card>`:'';
  const head=cooling?cooling.html:`<ha-card class="keys"><h2>${esc(this._sectionName(selected))}</h2>${keys?`<div class="readings">${keys}</div>`:''}</ha-card>`;
  // An extra whose entity does not exist (not fitted, disabled) gets no attribute and is not drawn.
  const extras=Object.entries(CURVE_EXTRAS[selected.category]||{}).flatMap(([k,r])=>{const e=entities.find(e=>e.register===r);return e?[` data-${k}="${esc(e.id)}"`]:[];}).join('');
  const curveHtml=curves.length?`<div class="curves">${curves.map(e=>`<genesis-wp-heating-curve data-curve="${esc(e.id)}"${extras}></genesis-wp-heating-curve>`).join('')}</div>`:'';
  // DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
  const flow=selected.category==='additional_heating_circuits'&&entities.find(e=>e.register==='derived_hc2_flow');
  const pumpHtml=flow?`<genesis-wp-pump data-pump="${esc(flow.id)}"></genesis-wp-pump>`:'';
  const graphic=diagram||(curveHtml||pumpHtml?`<div class="graphics">${curveHtml}${pumpHtml}</div>`:'');
  // The cooling settings stand beside the card as rows of the same kind.
  const beside=cooling&&groups.at(-1)?.[0]==='settings'?groups.pop()[1].sort((a,b)=>aside(a)-aside(b)):[];
  const side=beside.length?`<ha-card><h2>${esc(this._t('settings'))}</h2>${beside.map(e=>`<div class="check plain" title="${esc(this._fullName(e))}" data-entity="${esc(e.id)}" role="button" tabindex="0"><span>${esc(this._name(e))}</span><span class="value">${esc(this._value(e))}</span></div>`).join('')}</ha-card>`:'';
  const groupHtml=groups.map(([name,items])=>{
   const content=`<div class="readings">${items.map(e=>this._row(e)).join('')}</div>`;
   const title=esc(this._t(name));
   return `<ha-card><h2>${title}</h2>${content}</ha-card>`;}).join('');
  const layout=diagram?' stacked':side?' curve':' single';
  return `<div class="head${layout}">${head}${graphic}${side}</div><div class="groups">${groupHtml}</div>`;
 }
 // DHF-REQ: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-265
 _settings(entry){
  const options=Object.entries(LANGUAGES).map(([value,label])=>`<option value="${value}"${value===this._language?' selected':''}>${label}</option>`).join('');
  return `<ha-card class="display"><h2>${esc(this._t('display'))}</h2><label><span>${esc(this._t('language'))}</span><select data-language>${options}</select></label><label><span>${esc(this._t('flow_speed'))}</span><input type="range" data-flow-speed min="${FLOW_SPEED.min}" max="${FLOW_SPEED.max}" step="${FLOW_SPEED.step}" value="${this._flowSpeed}"></label><p class="state">${esc(this._t('display_note'))}</p></ha-card><genesis-wp-settings data-settings="${esc(entry)}"></genesis-wp-settings>`;
 }
 _render(){if(!this._hass)return;
  // DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-228
  ensureTranslations(this._hass,this._language,this._rerender);
  for(const [tag,cls] of [['genesis-wp-drawing',GenesisWpDeviceCard],['genesis-wp-heating-curve',GenesisWpHeatingCurveCard],['genesis-wp-pump',GenesisWpPumpCard],['genesis-wp-overview',GenesisWpOverview],['genesis-wp-settings',GenesisWpSettings]])
   if(!customElements.get(tag))customElements.define(tag,cls);
  const {entries,entry,sections,alarmSections,entities}=this._data();const selected=sections.find(s=>s.category===this._section);
  // DHF-REQ: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-251
  const hasHistory=sections.some(s=>s.category==='internal_heat_pump'),history=hasHistory&&this._section==='history',settings=this._section==='settings';
  const badge=s=>s.category==='alarms'?activeAlarms(entities):0;
  const select=entries.length>1?`<select data-entry aria-label="${esc(this._t('entry'))}">${entries.map(e=>`<option value="${esc(e)}"${e===entry?' selected':''}>${esc(this._titles?.[e]||e)}</option>`).join('')}</select>`:'';
  const toolbar=`<div class="toolbar"><ha-menu-button></ha-menu-button><div class="name">${esc(this._t('title'))}</div>${select}</div>`;
  const tabs=`<nav class="tabs" role="tablist"><button role="tab" data-tab="" aria-selected="${!selected&&!history&&!settings}">${esc(this._t('overview'))}</button>${hasHistory?`<button role="tab" data-tab="history" aria-selected="${history}">${esc(this._t('history'))}</button>`:''}${sections.map(s=>{const n=badge(s);return `<button role="tab" data-tab="${s.category}" aria-selected="${selected?.category===s.category}">${esc(this._sectionName(s))}${n?` <span class="badge">${n}</span>`:''}</button>`;}).join('')}<button role="tab" data-tab="settings" aria-selected="${settings}">${esc(this._t('settings_tab'))}</button></nav>`;
  const body=settings?this._settings(entry):history?`<genesis-wp-overview data-overview="${esc(entry)}"></genesis-wp-overview>`:selected?.category==='alarms'?this._alarms(alarmSections,entities):selected?this._detail(selected,entities,entry,sections.some(s=>s.category==='heating_system')):this._overview(sections,entities);
  const result=patch(this.shadowRoot,`<style>${CSS}</style>${toolbar}${tabs}<main${selected?.category==='alarms'?' class="lights"':selected&&DIAGRAMS.includes(selected.category)?' class="wide"':''} lang="${language(this._hass,this._language)}">${body}</main>`);
  if(result!=='unchanged')debug('render',this._section||'overview',result);
  const menu=this.shadowRoot.querySelector?.('ha-menu-button');if(menu){menu.hass=this._hass;menu.narrow=this._narrow;}
  for(const card of this.shadowRoot.querySelectorAll('[data-curve]')){const config=this._curveConfig(card.dataset);const key=JSON.stringify(config);
   if(card.__config!==key){card.__config=key;card.setConfig?.(config);}card.hass=this._hass;}
  for(const card of this.shadowRoot.querySelectorAll('[data-pump]')){const config={entity:card.dataset.pump,panel_language:this._language};const key=JSON.stringify(config);
   if(card.__config!==key){card.__config=key;card.setConfig?.(config);}card.hass=this._hass;}
  for(const view of this.shadowRoot.querySelectorAll('[data-overview]')){const config={entry:view.dataset.overview,panel_language:this._language};const key=JSON.stringify(config);
   if(view.__config!==key){view.__config=key;view.setConfig?.(config);}view.hass=this._hass;}
  for(const view of this.shadowRoot.querySelectorAll('[data-settings]')){const config={entry:view.dataset.settings,panel_language:this._language};const key=JSON.stringify(config);
   if(view.__config!==key){view.__config=key;view.setConfig?.(config);}view.hass=this._hass;}
  for(const card of this.shadowRoot.querySelectorAll('[data-diagram]')){const config={device:card.dataset.diagram,entry:card.dataset.entry,layout:'diagram',flow_speed:this._flowSpeed,panel_language:this._language};const key=JSON.stringify(config);
   if(card.__config!==key){card.__config=key;card.setConfig?.(config);}card.hass=this._hass;
   const box=card.parentNode;if(box?.classList){this._overflow(box);
    if(!box.__observed&&typeof ResizeObserver!=='undefined'){box.__observed=new ResizeObserver(()=>this._overflow(box));box.__observed.observe(box);}}}
 }
 // DHF-REQ: genesis-wp-ha/requirement-25
 // Curve card config from the element's data attributes: the curve entity plus the extras present.
 _curveConfig(data){const config={entity:data.curve,title:this._t('heating_curve',this._section==='additional_heating_circuits'?2:1),panel_language:this._language};
  for(const k of Object.keys(CURVE_EXTRAS.heating_system))if(data[k])config[k]=data[k];return config;}
 // The scroll hint shows whenever the diagram is wider than its card, whatever the viewport.
 // patch() resets the class to the template's; _render calls this again right after it.
 _overflow(box){const on=box.scrollWidth>box.clientWidth+1;if(box.classList.contains?.('overflow')!==on)box.classList.toggle('overflow',on);}
}
