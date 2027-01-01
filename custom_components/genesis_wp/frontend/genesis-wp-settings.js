// DHF-REQ: genesis-wp-ha/requirement-42
// Administrator part of the panel's Settings tab. It drives Home Assistant's own options flow and
// entity registry; nothing here reads from or writes to the heat pump.
import { language } from './labels.js';
import { debug, patch } from './patch.js';

const FLOW = 'config/config_entries/options/flow';
const TEXT = {
  en: {
    plant: 'Plant', automatic: 'Automatic follows what the heat pump reports.', save: 'Save', saved: 'Saved',
    invalid: 'Not saved. Check the values.', failed: 'The settings cannot be loaded.', retry: 'Try again',
    keep: 'Leave blank to keep the calibration.', none: 'None',
    fr2: 'Pump FR2, heating circuit 2', fr2_note: 'For a Grundfos ALPHA2 GO 25-60. Enter what its display shows. Without a reading, the flow is estimated from the pump curve. AUTOADAPT, night setback and settings made in the Grundfos app are not covered.',
    fr2_mode: 'Mode', fr2_level: 'Level', fr2_display_flow: 'Flow on the display',
    fr2_used: 'Flow in use', fr2_display: 'from the display', fr2_curve: 'estimated from the pump curve', fr2_unset: 'Not set. Without it there are no circuit 2 estimates.',
    ids_title: 'Entity IDs', ids: 'Update IDs after upgrade',
    warning: 'Keeps the history. Dashboards, automations and scripts that use the old IDs must be updated by hand.',
    current: 'All IDs are up to date.', confirm: 'Rename {n} IDs now', cancel: 'Cancel', updated: 'Updated. Old and new IDs:',
    ids_failed: 'Not renamed: {n}',
  },
  de: {
    plant: 'Anlage', automatic: 'Automatisch folgt dem, was die Wärmepumpe meldet.', save: 'Speichern', saved: 'Gespeichert',
    invalid: 'Nicht gespeichert. Bitte die Werte prüfen.', failed: 'Die Einstellungen können nicht geladen werden.', retry: 'Erneut versuchen',
    keep: 'Leer lassen, um die Kalibrierung zu behalten.', none: 'Keiner',
    fr2: 'Pumpe FR2, Heizkreis 2', fr2_note: 'Für eine Grundfos ALPHA2 GO 25-60. Eingeben, was ihr Display zeigt. Ohne abgelesenen Volumenstrom wird er aus der Pumpenkennlinie geschätzt. AUTOADAPT, Nachtabsenkung und Einstellungen aus der Grundfos-App sind nicht berücksichtigt.',
    fr2_mode: 'Betriebsart', fr2_level: 'Stufe', fr2_display_flow: 'Volumenstrom am Display',
    fr2_used: 'Verwendeter Volumenstrom', fr2_display: 'vom Display', fr2_curve: 'aus der Pumpenkennlinie geschätzt', fr2_unset: 'Nicht eingestellt. Ohne Angabe gibt es keine Schätzwerte für Heizkreis 2.',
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
select{width:160px}select.entity{flex:1 0 100%;min-width:0;max-width:100%;text-overflow:ellipsis}input[type=number]{width:104px}.unit{display:inline-block;width:48px;padding-inline-start:var(--ha-space-2);color:var(--secondary-text-color)}
.note{margin:0 0 var(--ha-space-3);font-size:var(--ha-font-size-s);color:var(--secondary-text-color)}
.error{flex-basis:100%;color:var(--error-color);font-size:var(--ha-font-size-s)}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--ha-space-3);margin-top:var(--ha-space-4)}
button{font:inherit;font-weight:var(--ha-font-weight-medium);cursor:pointer;padding:var(--ha-space-2) var(--ha-space-4);border:1px solid var(--primary-color);border-radius:var(--ha-border-radius-md,8px);background:transparent;color:var(--primary-color)}
button.main{background:var(--primary-color);color:var(--text-primary-color,#fff)}button:disabled{opacity:.5;cursor:default}
ul{list-style:none;margin:0 0 var(--ha-space-3);padding:0;font-size:var(--ha-font-size-s)}li{overflow-wrap:anywhere;margin-bottom:var(--ha-space-2)}
.fr2{margin-top:var(--ha-space-4);padding-top:var(--ha-space-4);border-top:1px solid var(--divider-color)}.fr2 select{width:auto;max-width:100%}.used{margin:var(--ha-space-3) 0 0}
.ids .actions{margin:0 0 var(--ha-space-2)}`;

export class GenesisWpSettings extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: 'open'});
    this.shadowRoot.addEventListener('click', event => {
      const action = event.target?.closest?.('[data-action]')?.dataset.action;
      if (action) this._act(action);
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
    this._form = form;
    this._render();
  }
  _input() {
    const values = {};
    for (const field of this._form.data_schema) {
      const control = this.shadowRoot.querySelector(`[data-field="${field.name}"]`);
      if (field.type === 'boolean') values[field.name] = control.checked;
      else if (field.selector?.select) { if (control.value) values[field.name] = control.value; }
      else if (field.selector?.entity) { if (control.value) values[field.name] = control.value; }
      else if (control.value !== '') values[field.name] = Number(control.value);
    }
    return values;
  }
  async _save() {
    this._busy = true; this._message = undefined;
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
    if (action === 'save') this._save();
    if (action === 'retry') { this._form = undefined; this._openFlow(); }
    if (action === 'ids') { this._confirm = true; this._render(); }
    if (action === 'cancel') { this._confirm = false; this._render(); }
    if (action === 'confirm') this._rename();
  }

  // DHF-REQ: genesis-wp-ha/requirement-43 genesis-wp-ha/ac-268
  _entitySelect({device_class: wanted, exclude_entities: excluded}, data, preset) {
    const classes = [wanted].flat(), states = this._hass.states, hidden = new Set(excluded);
    const name = id => states[id]?.attributes.friendly_name || id;
    const ids = Object.keys(states).filter(id => id.startsWith('sensor.') && classes.includes(states[id].attributes.device_class) && !hidden.has(id));
    // A saved sensor that is gone stays selectable, so saving another option does not drop it.
    if (preset && !ids.includes(preset)) ids.push(preset);
    const names = ids.map(name), text = id => names.filter(n => n === name(id)).length > 1 ? `${name(id)} (${id})` : name(id);
    ids.sort((a, b) => text(a).localeCompare(text(b)));
    return `<select class="entity" ${data}><option value="">${esc(this._t('none'))}</option>${
      ids.map(id => `<option value="${esc(id)}"${id === preset ? ' selected' : ''}>${esc(text(id))}</option>`).join('')}</select>`;
  }
  _field(field) {
    const step = this._form.step_id, preset = field.description?.suggested_value ?? field.default ?? '';
    // The unit stands behind the input, so the label does not repeat it.
    // The section's heading names the pump; Home Assistant's own form has no such heading.
    const label = esc(TEXT[this._language()][field.name] || (this._text(`options.step.${step}.data.${field.name}`) || field.name).replace(/ \[[^\]]*\]$/, ''));
    const error = this._form.errors?.[field.name], data = `data-field="${esc(field.name)}"`;
    let control;
    if (field.type === 'boolean') control = `<input type="checkbox" ${data}${preset ? ' checked' : ''}>`;
    else if (field.selector?.select) {
      const {options, translation_key} = field.selector.select;
      control = `<select ${data}>${preset ? '' : '<option value="" selected></option>'}${options.map(o => `<option value="${esc(o)}"${o === preset ? ' selected' : ''}>${esc(this._text(`selector.${translation_key}.options.${o}`) || o)}</option>`).join('')}</select>`;
    } else if (field.selector?.entity) control = this._entitySelect(field.selector.entity, data, preset);
    else {
      const {min, max, step: by, unit_of_measurement: unit} = field.selector?.number || {};
      const limits = Object.entries({min, max, step: by}).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
      control = `<span><input type="number" ${data}${limits} value="${esc(preset)}"><span class="unit">${esc(unit)}</span></span>`;
    }
    const note = field.name === 'hc2_room_set_point' ? `<br><span class="note">${esc(this._t('keep'))}</span>` : '';
    return `<label><span>${label}${note}</span>${control}${error ? `<span class="error">${esc(this._text(`options.error.${error}`) || error)}</span>` : ''}</label>`;
  }
  // DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-276
  _flowInUse() {
    const estimate = Object.entries(this._hass.states).find(([id, s]) => s.attributes.register === 'derived_hc2_return'
      && (this._hass.devices?.[this._hass.entities?.[id]?.device_id]?.identifiers || []).some(([domain, key]) => domain === 'genesis_wp' && key.startsWith(`${this._config.entry}_`)));
    if (!estimate) return '';
    const {circuit_flow: flow, circuit_flow_source: source} = estimate[1].attributes;
    return `<p class="used">${typeof flow === 'number'
      ? `${esc(this._t('fr2_used'))}: <b>${esc((flow * 0.06).toLocaleString(this._language(), {maximumFractionDigits: 2}))} m³/h</b> ${esc(this._t(source === 'curve' ? 'fr2_curve' : 'fr2_display'))}`
      : esc(this._t('fr2_unset'))}</p>`;
  }
  _plant() {
    const form = this._form, message = this._message ? `<span role="status"${this._message === 'invalid' ? ' class="error"' : ''}>${esc(this._t(this._message))}</span>` : '';
    if (!form) return `<div class="actions">${message}</div>`;
    if (form.failed) return `<p class="note">${esc(this._t('failed'))}</p><div class="actions"><button data-action="retry">${esc(this._t('retry'))}</button></div>`;
    const base = form.errors?.base;
    const fields = list => `<div class="fields">${list.map(f => this._field(f)).join('')}</div>`;
    const pump = form.data_schema.filter(f => f.name.startsWith('fr2_'));
    return `<p class="note">${esc(this._t('automatic'))}</p>${fields(form.data_schema.filter(f => !pump.includes(f)))}${
      pump.length ? `<section class="fr2"><h2>${esc(this._t('fr2'))}</h2><p class="note">${esc(this._t('fr2_note'))}</p>${fields(pump)}${this._flowInUse()}</section>` : ''}${
      base ? `<span class="error">${esc(this._text(`options.error.${base}`) || base)}</span>` : ''
    }<div class="actions"><button class="main" data-action="save"${this._busy ? ' disabled' : ''}>${esc(this._t('save'))}</button>${message}</div>`;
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
      ? `<ha-card><h2>${esc(this._t('plant'))}</h2>${this._plant()}</ha-card><ha-card class="ids"><h2>${esc(this._t('ids_title'))}</h2>${this._idCard()}</ha-card>` : ''}`);
  }
}
