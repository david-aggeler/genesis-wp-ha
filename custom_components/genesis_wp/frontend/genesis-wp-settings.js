// DHF-REQ: genesis-wp-ha/requirement-42
// Administrator part of the panel's Settings tab. It drives Home Assistant's own options flow and
// entity registry; nothing here reads from or writes to the heat pump.
import { language, reasonText } from './labels.js';
import { debug, patch } from './patch.js';

const FLOW = 'config/config_entries/options/flow';
const SETTING = 'fr2_setting', VALVES = 'fr2_valves'; // as in fr2.py
const TEXT = {
  en: {
    plant: 'Plant', automatic: 'Automatic follows what the heat pump reports.', save: 'Save', saved: 'Saved',
    invalid: 'Not saved. Check the values.', failed: 'The settings cannot be loaded.', retry: 'Try again',
    keep: 'Leave blank to keep the calibration.', none: 'None',
    fr2: 'Pump FR2, heating circuit 2 (optional)', fr2_note: 'Only for a Grundfos ALPHA2 GO 25-60. Gives the circuit 2 flow for the heat to the rooms and the return temperature. The flow follows the open valves. Measured in a house with 11 valves, a rough value in any other.',
    fr2_setting: 'Pump setting', fr2_other: 'Not used (no such pump, or another setting such as AUTOADAPT)', fr2_valves: 'Floor heating valves',
    fr2_search: 'Search switches, e.g. valve', fr2_all: 'All {n} found', fr2_selected: '{n} selected', fr2_no_match: 'No switch found.', fr2_choose: 'Not used: no flow and no circuit 2 estimates. Everything else works without it.',
    fr2_none: 'None selected: calculated with 11 open valves.', valve_on: 'open', valve_off: 'closed', valve_missing: 'unavailable',
    fr2_used: 'Flow now', fr2_open: '{n} valves open', fr2_assumed: 'calculated with 11 open valves', fr2_unset: 'No flow, so there are no circuit 2 estimates',
    ids_title: 'Entity IDs', ids: 'Update IDs after upgrade',
    warning: 'Keeps the history. Dashboards, automations and scripts that use the old IDs must be updated by hand.',
    current: 'All IDs are up to date.', confirm: 'Rename {n} IDs now', cancel: 'Cancel', updated: 'Updated. Old and new IDs:',
    ids_failed: 'Not renamed: {n}',
  },
  de: {
    plant: 'Anlage', automatic: 'Automatisch folgt dem, was die Wärmepumpe meldet.', save: 'Speichern', saved: 'Gespeichert',
    invalid: 'Nicht gespeichert. Bitte die Werte prüfen.', failed: 'Die Einstellungen können nicht geladen werden.', retry: 'Erneut versuchen',
    keep: 'Leer lassen, um die Kalibrierung zu behalten.', none: 'Keiner',
    fr2: 'Pumpe FR2, Heizkreis 2 (optional)', fr2_note: 'Nur für eine Grundfos ALPHA2 GO 25-60. Liefert den Volumenstrom von Heizkreis 2 für die Wärme an die Räume und die Rücklauftemperatur. Der Volumenstrom folgt den offenen Ventilen. Gemessen in einem Haus mit 11 Ventilen, in anderen ein grober Wert.',
    fr2_setting: 'Einstellung der Pumpe', fr2_other: 'Nicht verwendet (keine solche Pumpe oder andere Einstellung, z. B. AUTOADAPT)', fr2_valves: 'Ventile der Fussbodenheizung',
    fr2_search: 'Schalter suchen, z. B. Ventil', fr2_all: 'Alle {n} gefundenen', fr2_selected: '{n} gewählt', fr2_no_match: 'Kein Schalter gefunden.', fr2_choose: 'Nicht verwendet: kein Volumenstrom und keine Schätzwerte für Heizkreis 2. Alles andere funktioniert ohne.',
    fr2_none: 'Keine gewählt: gerechnet mit 11 offenen Ventilen.', valve_on: 'offen', valve_off: 'geschlossen', valve_missing: 'nicht verfügbar',
    fr2_used: 'Volumenstrom jetzt', fr2_open: '{n} Ventilen offen', fr2_assumed: 'gerechnet mit 11 offenen Ventilen', fr2_unset: 'Kein Volumenstrom, daher keine Schätzwerte für Heizkreis 2',
    ids_title: 'Entitäts-IDs', ids: 'IDs nach Upgrade aktualisieren',
    warning: 'Der Verlauf bleibt erhalten. Dashboards, Automationen und Skripte mit den alten IDs müssen von Hand angepasst werden.',
    current: 'Alle IDs sind aktuell.', confirm: '{n} IDs jetzt umbenennen', cancel: 'Abbrechen', updated: 'Aktualisiert. Alte und neue IDs:',
    ids_failed: 'Nicht umbenannt: {n}',
  },
};
// Registers whose default entity ID changed, and the previous default for a current one, in the
// two languages Home Assistant builds these IDs in (change_request-115).
const RENAMED = new Set(['derived_heat_to_rooms', 'derived_heat_to_rooms_today']);
const previousId = id => id.replace(/_(?:estimated_(heat_to_the_rooms)|geschatzte_(warme_an_die_raume))/, (_, en, de) => `_${en || de}`);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CSS = `:host{display:block}
ha-card{display:block;padding:var(--ha-space-4);margin-bottom:var(--ha-space-4)}
h2{margin:0 0 var(--ha-space-3);font-size:var(--ha-font-size-l);font-weight:var(--ha-font-weight-medium)}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:var(--ha-space-3) var(--ha-space-8,32px)}
label{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--ha-space-1) var(--ha-space-3)}
label>span:first-child{flex:1}
input,select{box-sizing:border-box;font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:var(--ha-border-radius-sm,4px);padding:var(--ha-space-1) var(--ha-space-2)}
select{width:160px}select.entity{flex:1 0 100%;min-width:0;max-width:100%;text-overflow:ellipsis}input[type=number]{width:104px}
.note{margin:0 0 var(--ha-space-3);font-size:var(--ha-font-size-s);color:var(--secondary-text-color)}
.error{flex-basis:100%;color:var(--error-color);font-size:var(--ha-font-size-s)}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--ha-space-3);margin-top:var(--ha-space-4)}
button{font:inherit;font-weight:var(--ha-font-weight-medium);cursor:pointer;padding:var(--ha-space-2) var(--ha-space-4);border:1px solid var(--primary-color);border-radius:var(--ha-border-radius-md,8px);background:transparent;color:var(--primary-color)}
button.main{background:var(--primary-color);color:var(--text-primary-color,#fff)}button:disabled{opacity:.5;cursor:default}
ul{list-style:none;margin:0 0 var(--ha-space-3);padding:0;font-size:var(--ha-font-size-s)}li{overflow-wrap:anywhere;margin-bottom:var(--ha-space-2)}
.fr2 h3{margin:var(--ha-space-4) 0 var(--ha-space-2);font-size:inherit;font-weight:inherit}.fr2 .setting,.fr2 .valves{max-width:560px}
.fr2 select{width:auto;flex:1 0 100%;min-width:0;max-width:100%}.fr2 input[type=search]{width:100%;max-width:560px}
.valves{margin:var(--ha-space-2) 0;font-size:inherit}.valves li{margin:0;border-bottom:1px solid var(--divider-color)}.valves .all{font-weight:var(--ha-font-weight-medium)}
.valves label{display:grid;grid-template-columns:auto 1fr auto 10px;gap:var(--ha-space-3);padding:var(--ha-space-1) 0;cursor:pointer}.valves input{margin:0;width:18px;height:18px;accent-color:var(--primary-color)}
.valves i{width:10px;height:10px;box-sizing:border-box;border-radius:50%;border:2px solid var(--secondary-text-color)}.valves .on i{background:var(--success-color,#43a047);border-color:var(--success-color,#43a047)}.valves .missing i{border-color:var(--error-color)}
.valves .state{color:var(--secondary-text-color);font-size:var(--ha-font-size-s)}
.used{margin:var(--ha-space-3) 0 0}
.ids .actions{margin:0 0 var(--ha-space-2)}`;

export class GenesisWpSettings extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this.shadowRoot.addEventListener('click', event => {
      const action = event.target?.closest?.('[data-action]')?.dataset.action;
      if (action) this._act(action);
    });
    this.shadowRoot.addEventListener('change', event => {
      const {dataset = {}, checked} = event.target || {};
      if ('valve' in dataset) this._tick([dataset.valve], checked);
      if ('allValves' in dataset) this._tick(this._matches(), checked);
    });
    this.shadowRoot.addEventListener('input', event => {
      if (!event.target?.dataset || !('valveSearch' in event.target.dataset)) return;
      this._search = event.target.value;
      this._render();
    });
  }
  setConfig(config) {
    if (config.entry !== this._config?.entry) { this._closeFlow(); this._form = this._ids = this._message = undefined; this._done = []; this._loadedFor = undefined; }
    this._config = config;
    this._load();
    this._render();
  }
  set hass(hass) { this._hass = hass; this._load(); this._render(); }
  connectedCallback() { this._load(); }
  disconnectedCallback() { this._closeFlow(); this._form = undefined; this._loadedFor = undefined; }
  get _admin() { return Boolean(this._hass?.user?.is_admin); }
  _language() { return language(this._hass, this._config?.panel_language); }
  _t(key, n) { return TEXT[this._language()][key].replace('{n}', n); }

  // One load per entry; hass updates arrive every few seconds.
  _load() {
    if (!this._admin || !this._config?.entry) return;
    this._loadTexts();
    if (this._loadedFor === this._config.entry) return;
    this._loadedFor = this._config.entry;
    this._openFlow();
    this._loadIds();
  }
  // The options flow's own labels and errors, in the panel's language.
  _loadTexts() {
    const lang = this._language();
    this._texts ??= {};
    if (this._texts[lang]) return;
    this._texts[lang] = {};
    Promise.all(['options', 'selector'].map(category =>
      this._hass.callWS({type: 'frontend/get_translations', language: lang, category, integration: ['genesis_wp']})))
      .then(parts => { this._texts[lang] = Object.assign({}, ...parts.map(p => p?.resources)); this._render(); })
      .catch(error => console.warn('Cannot load settings texts', error));
  }
  _text(path) { return this._texts?.[this._language()]?.[`component.genesis_wp.${path}`]; }

  // DHF-REQ: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-266
  async _openFlow() {
    const entry = this._config.entry;
    try {
      const form = await this._hass.callApi('POST', FLOW, {handler: entry});
      if (entry !== this._loadedFor) { this._hass.callApi('DELETE', `${FLOW}/${form.flow_id}`).catch(() => {}); return; }
      this._show(form);
    } catch (error) {
      console.warn('Cannot open the options flow', error);
      this._form = {failed: true};
      this._render();
    }
  }
  // An abandoned flow would stay open in Home Assistant.
  _closeFlow() {
    if (this._form?.flow_id) this._hass.callApi('DELETE', `${FLOW}/${this._form.flow_id}`).catch(() => {});
  }
  _show(form) {
    // Another page or a fresh form must not inherit what was typed before.
    if (!this._form || form.step_id !== this._form.step_id || form.flow_id !== this._form.flow_id) this.shadowRoot.__genesisHtml = undefined;
    // The valves as selected but not yet saved; an error keeps them.
    if (form.flow_id !== this._form?.flow_id) this._valves = [...form.data_schema?.find(f => f.name === VALVES)?.description?.suggested_value || []], this._listed = new Set(this._valves), this._search = '';
    this._form = form;
    this._render();
  }
  _input() {
    const values = {};
    for (const field of this._form.data_schema) {
      if (field.name === VALVES) { if (this._valves.length) values[VALVES] = this._valves; continue; }
      const control = this.shadowRoot.querySelector(`[data-field="${field.name}"]`);
      if (field.type === 'boolean') values[field.name] = control.checked;
      else if (field.selector?.select) { if (control.value) values[field.name] = control.value; }
      else if (field.selector?.entity) { if (control.value) values[field.name] = control.value; }
      else if (control.value !== '') values[field.name] = Number(control.value);
    }
    return values;
  }
  // Every card saves the whole form: Home Assistant replaces all options at once.
  async _save(at) {
    this._busy = true; this._message = undefined; this._at = at;
    const input = this._input();
    this._render();
    try {
      const result = await this._hass.callApi('POST', `${FLOW}/${this._form.flow_id}`, input);
      this._busy = false;
      if (result.type === 'form') {
        if (Object.keys(result.errors || {}).length) this._message = 'invalid';
        this._show(result);
      } else {
        this._message = 'saved';
        this._form = undefined;
        await this._openFlow();
      }
    } catch (error) {
      console.warn('Cannot save the settings', error);
      this._busy = false;
      // 400: the schema refused a value, the flow stays open. Anything else needs a new flow.
      if (error?.status_code === 400) {
        this._message = 'invalid';
        this._form = {...this._form, errors: error.body?.errors || {}};
      } else this._form = {failed: true};
      this._render();
    }
  }

  // DHF-REQ: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-267
  // Outdated: the ID equals the previous default. An ID the user chose differs from it and stays.
  async _loadIds() {
    const entry = this._config.entry;
    const devices = Object.entries(this._hass.devices || {})
      .filter(([, d]) => (d.identifiers || []).some(([domain, id]) => domain === 'genesis_wp' && id.startsWith(`${entry}_`))).map(([id]) => id);
    const ids = Object.entries(this._hass.states)
      .filter(([id, state]) => RENAMED.has(state.attributes.register) && devices.includes(this._hass.entities?.[id]?.device_id)).map(([id]) => id);
    try {
      const automatic = ids.length ? await this._hass.callWS({type: 'config/entity_registry/get_automatic_entity_ids', entity_ids: ids}) : {};
      this._ids = ids.filter(id => automatic[id] && automatic[id] !== id && previousId(automatic[id]) === id).map(id => [id, automatic[id]]);
    } catch (error) {
      console.warn('Cannot check the entity IDs', error);
      this._ids = undefined;
    }
    this._render();
  }
  async _rename() {
    this._confirm = false; this._busy = true; this._failed = [];
    this._render();
    for (const [from, to] of this._ids) {
      try {
        await this._hass.callWS({type: 'config/entity_registry/update', entity_id: from, new_entity_id: to});
        this._done.push([from, to]);
      } catch (error) {
        console.warn('Cannot rename', from, error);
        this._failed.push(from);
      }
    }
    this._ids = this._ids.filter(([from]) => this._failed.includes(from));
    this._busy = false;
    this._render();
  }
  _act(action) {
    debug('settings', action);
    if (this._busy) return;
    if (action === 'save' || action === 'save-fr2') this._save(action);
    if (action === 'retry') { this._form = undefined; this._openFlow(); }
    if (action === 'ids') { this._confirm = true; this._render(); }
    if (action === 'cancel') { this._confirm = false; this._render(); }
    if (action === 'confirm') this._rename();
  }

  // DHF-REQ: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-268
  _entitySelect({device_class: wanted, exclude_entities: excluded}, data, preset) {
    const classes = [wanted].flat(), states = this._hass.states, hidden = new Set(excluded);
    const ids = Object.keys(states).filter(id => id.startsWith('sensor.') && classes.includes(states[id].attributes.device_class) && !hidden.has(id));
    // A saved sensor that is gone stays selectable, so saving another option does not drop it.
    if (preset && !ids.includes(preset)) ids.push(preset);
    return `<select class="entity" ${data}><option value="">${esc(this._t('none'))}</option>${
      this._named(ids).map(([id, text]) => `<option value="${esc(id)}"${id === preset ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
  }
  // [entity ID, name] sorted by name; the ID follows a name that occurs twice.
  _named(ids) {
    const name = id => this._hass.states[id]?.attributes.friendly_name || id, names = ids.map(name);
    return ids.map(id => [id, names.filter(n => n === name(id)).length > 1 ? `${name(id)} (${id})` : name(id)])
      .sort(([, a], [, b]) => a.localeCompare(b, undefined, {numeric: true}));
  }
  _field(field) {
    const step = this._form.step_id, preset = field.description?.suggested_value ?? field.default ?? '';
    // DHF-REQ: genesis-wp-ha/requirement-42 genesis-wp-ha/ac-277
    // Text, unit in brackets, input. Some of Home Assistant's own labels already end with the unit.
    const unit = field.selector?.number?.unit_of_measurement;
    const label = esc((this._text(`options.step.${step}.data.${field.name}`) || field.name).replace(/ \[[^\]]*\]$/, '') + (unit ? ` [${unit}]` : ''));
    const error = this._form.errors?.[field.name], data = `data-field="${esc(field.name)}"`;
    let control;
    if (field.type === 'boolean') control = `<input type="checkbox" ${data}${preset ? ' checked' : ''}>`;
    else if (field.selector?.select) {
      const {options, translation_key} = field.selector.select;
      control = `<select ${data}>${preset ? '' : '<option value="" selected></option>'}${options.map(o => `<option value="${esc(o)}"${o === preset ? ' selected' : ''}>${esc(this._text(`selector.${translation_key}.options.${o}`) || o)}</option>`).join('')}</select>`;
    } else if (field.selector?.entity) control = this._entitySelect(field.selector.entity, data, preset);
    else control = this._number(field, data, preset);
    const note = field.name === 'hc2_room_set_point' ? `<br><span class="note">${esc(this._t('keep'))}</span>` : '';
    return `<label><span>${label}${note}</span>${control}${this._error(error)}</label>`;
  }
  _error(error) { return error ? `<span class="error">${esc(this._text(`options.error.${error}`) || error)}</span>` : ''; }
  _number(field, data, preset) {
    const {min, max, step: by} = field.selector?.number || {};
    const limits = Object.entries({min, max, step: by}).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
    return `<input type="number" ${data}${limits} value="${esc(preset)}">`;
  }
  // Decimal point in German too, as in the number inputs and the panel's other values.
  _flow(value) { return value.toLocaleString('en', {minimumFractionDigits: 1, maximumFractionDigits: value < 0.1 ? 2 : 1}); }
  // DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
  _pumpSetting(field) {
    const {options, translation_key} = field.selector.select, active = field.description?.suggested_value ?? '';
    const option = (value, text) => `<option value="${esc(value)}"${value === active ? ' selected' : ''}>${esc(text)}</option>`;
    return `<label class="setting"><span>${esc(this._t('fr2_setting'))}</span><select data-field="${SETTING}">${
      option('', this._t('fr2_other'))}${options.map(o => option(o, this._text(`selector.${translation_key}.options.${o}`) || o)).join('')}</select>${
      this._error(this._form.errors?.[SETTING])}</label>`;
  }
  // Switches that match the search. A group's members are switches themselves and would count twice.
  _matches() {
    const states = this._hass.states, search = (this._search || '').trim().toLowerCase();
    return search ? Object.keys(states).filter(id => id.startsWith('switch.') && !Array.isArray(states[id].attributes.entity_id)
      && `${states[id].attributes.friendly_name || ''} ${id}`.toLowerCase().includes(search)) : [];
  }
  _tick(ids, on) {
    this._valves = on ? [...new Set([...this._valves, ...ids])] : this._valves.filter(id => !ids.includes(id));
    for (const id of ids) this._listed.add(id);
    this._render();
  }
  // DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
  // One tick list: the search results, or without a search every switch that was ticked since the form opened.
  _valveList() {
    const states = this._hass.states, chosen = this._valves, searching = Boolean((this._search || '').trim());
    const ids = searching ? this._matches() : [...this._listed], ticked = on => on ? ' checked' : '';
    const rows = this._named(ids).map(([id, name]) => {
      const state = ['on', 'off'].includes(states[id]?.state) ? states[id].state : 'missing';
      return `<li class="${state}"><label><input type="checkbox" data-valve="${esc(id)}"${ticked(chosen.includes(id))}><span>${esc(name)}</span><span class="state">${esc(this._t(`valve_${state}`))}</span><i></i></label></li>`;
    });
    const all = searching && rows.length ? `<li class="all"><label><input type="checkbox" data-all-valves${ticked(ids.every(id => chosen.includes(id)))}><span>${esc(this._t('fr2_all', rows.length))}</span></label></li>` : '';
    const note = searching && !rows.length ? 'fr2_no_match' : !chosen.length && !searching ? 'fr2_none' : '';
    return `<h3>${esc(this._t('fr2_valves'))} (${esc(this._t('fr2_selected', chosen.length))})</h3><input type="search" data-valve-search placeholder="${esc(this._t('fr2_search'))}" aria-label="${esc(this._t('fr2_search'))}"><ul class="valves">${all}${rows.join('')}</ul><p class="note">${note ? esc(this._t(note)) : ''}</p>${this._error(this._form.errors?.[VALVES])}`;
  }
  // DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
  _flowInUse() {
    const estimate = Object.entries(this._hass.states).find(([id, s]) => s.attributes.register === 'derived_hc2_return'
      && (this._hass.devices?.[this._hass.entities?.[id]?.device_id]?.identifiers || []).some(([domain, key]) => domain === 'genesis_wp' && key.startsWith(`${this._config.entry}_`)));
    if (!estimate) return '';
    const {circuit_flow: flow, open_valves: open, valves} = estimate[1].attributes;
    if (estimate[1].attributes.reason_code === 'not_configured') return `<p class="used">${esc(this._t('fr2_choose'))}</p>`;
    const why = reasonText(this._hass, estimate[1], this._config.panel_language);
    return `<p class="used">${typeof flow === 'number'
      ? `${esc(this._t('fr2_used'))}: <b>${esc(this._flow(flow * 0.06))} m³/h</b>, ${esc(typeof open === 'number' ? this._t('fr2_open', `${open} ${this._language() === 'de' ? 'von' : 'of'} ${valves}`) : this._t('fr2_assumed'))}`
      : esc(`${this._t('fr2_unset')}${why ? ` (${why})` : ''}.`)}</p>`;
  }
  _saveRow(action) {
    const message = this._message && (this._at || 'save') === action ? `<span role="status"${this._message === 'invalid' ? ' class="error"' : ''}>${esc(this._t(this._message))}</span>` : '';
    return `<div class="actions">${this._form ? `<button class="main" data-action="${action}"${this._busy ? ' disabled' : ''}>${esc(this._t('save'))}</button>` : ''}${message}</div>`;
  }
  _plant() {
    const form = this._form;
    if (!form) return this._saveRow('save');
    if (form.failed) return `<p class="note">${esc(this._t('failed'))}</p><div class="actions"><button data-action="retry">${esc(this._t('retry'))}</button></div>`;
    return `<p class="note">${esc(this._t('automatic'))}</p><div class="fields">${form.data_schema.filter(f => !f.name.startsWith('fr2_')).map(f => this._field(f)).join('')}</div>${
      this._error(form.errors?.base)}${this._saveRow('save')}`;
  }
  // DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
  _pumpCard() {
    const fields = (this._form?.data_schema || []).filter(f => f.name.startsWith('fr2_'));
    return fields.length ? `<ha-card class="fr2"><h2>${esc(this._t('fr2'))}</h2><p class="note">${esc(this._t('fr2_note'))}</p>${this._pumpSetting(fields.find(f => f.name === SETTING))}${this._valveList()}${this._flowInUse()}${this._saveRow('save-fr2')}</ha-card>` : '';
  }
  _idList(rows) { return `<ul>${rows.map(([from, to]) => `<li>${esc(from)}<br>→ ${esc(to)}</li>`).join('')}</ul>`; }
  _idCard() {
    const pending = this._ids || [], done = this._done || [];
    const disabled = this._busy ? ' disabled' : '';
    const buttons = this._confirm
      ? `<button class="main" data-action="confirm"${disabled}>${esc(this._t('confirm', pending.length))}</button><button data-action="cancel">${esc(this._t('cancel'))}</button>`
      : `<button data-action="ids"${disabled}>${esc(this._t('ids'))}</button>`;
    const todo = pending.length ? `<div class="actions">${buttons}</div><p class="note">${esc(this._t('warning'))}</p>${this._idList(pending)}`
      : this._ids && !done.length ? `<p class="note">${esc(this._t('current'))}</p>` : '';
    const failed = this._failed?.length ? `<p class="error">${esc(this._t('ids_failed', this._failed.join(', ')))}</p>` : '';
    return `${todo}${failed}${done.length ? `<p class="note" role="status">${esc(this._t('updated'))}</p>${this._idList(done)}` : ''}`;
  }
  _render() {
    if (!this._hass || !this._config) return;
    patch(this.shadowRoot, `<style>${CSS}</style>${this._admin
      ? `<ha-card><h2>${esc(this._t('plant'))}</h2>${this._plant()}</ha-card>${this._pumpCard()}<ha-card class="ids"><h2>${esc(this._t('ids_title'))}</h2>${this._idCard()}</ha-card>` : ''}`);
    // A box the user clicked ignores its attribute, so "all" has to set the property.
    for (const box of this.shadowRoot.querySelectorAll?.('.valves input') || []) box.checked = box.hasAttribute('checked');
  }
}
