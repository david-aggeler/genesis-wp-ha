import { patch } from './patch.js';
import { language, reasonText } from './labels.js';
import { translate } from './texts.js';
import { flowInLitersPerMinute } from './genesis-wp-device-card.js';
// DHF-REQ: genesis-wp-ha/requirement-45 genesis-wp-ha/ac-279
// Live diagram of the circuit 2 pump FR2 on the Circuit 2 tab: head over flow with the pump line of the
// saved setting, the circuit curve for the open valves and the operating point. The points and readings
// are attributes of the circuit 2 flow sensor and come from the library; the card only draws them.
// Config: { entity: <circuit 2 flow sensor>, panel_language?: str }
const DEFAULT_W = 400, MAX_H = 360, CHAR_W = 7;
const PAD = {left: 48, right: 14, top: 14, bottom: 42};
const MODES = {proportional_pressure: 'Proportional pressure (radiator symbol)', constant_pressure: 'Constant pressure (floor heating symbol)', constant_curve: 'Constant curve (no symbol)'};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const points = value => Array.isArray(value) ? value.filter(p => Array.isArray(p) && p.every(Number.isFinite)) : [];

// An axis from 0 to the first tick at or past the maximum, stepping by 1, 2 or 5 x 10^n.
export function zeroAxis(max, count) {
  const raw = max / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find(f => f * power >= raw - 1e-9) * power;
  const n = Math.ceil(max / step - 1e-9);
  return {high: n * step, ticks: Array.from({length: n + 1}, (_, i) => Number((i * step).toFixed(3)))};
}

// The part of a line up to x, with the point at x interpolated.
export function until(line, x) {
  const out = [];
  for (const [i, p] of line.entries()) {
    if (p[0] <= x) { out.push(p); continue; }
    const q = line[i - 1];
    if (q && q[0] < x) out.push([x, q[1] + (p[1] - q[1]) * (x - q[0]) / (p[0] - q[0])]);
    break;
  }
  return out;
}

export class GenesisWpPumpCard extends HTMLElement {
  setConfig(config) {
    if (typeof config?.entity !== 'string' || !config.entity) throw new Error('entity is required: the circuit 2 flow sensor');
    this._config = config;
    if (!this.shadowRoot) {
      this.attachShadow({mode: 'open'});
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(entries => {
        const width = Math.round(entries[0].contentRect.width) - 32;
        if (width > 0 && width !== this._width) { this._width = width; this._render(); }
      }).observe(this);
    }
  }
  set hass(hass) { this._hass = hass; this._render(); }
  get _lang() { return language(this._hass, this._config.panel_language); }
  _t(text, values = {}) {
    return Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, value), translate(this._lang, text));
  }
  _number(value, digits) {
    return new Intl.NumberFormat(this._lang === 'de' ? 'de-CH' : 'en', {minimumFractionDigits: digits, maximumFractionDigits: digits}).format(value);
  }

  _render() {
    if (!this._config || !this._hass || !this.shadowRoot) return;
    const state = this._hass.states[this._config.entity], a = state?.attributes || {};
    const pump = points(a.pump_curve), circuit = points(a.circuit_curve), readings = points(a.readings);
    const liters = flowInLitersPerMinute(state), flow = liters === null ? null : liters * 0.06; // m³/h, as on the pump's display
    const now = flow > 0 && Number.isFinite(a.head) ? [flow, a.head] : null;
    const [, mode, level] = /^(.*)_(i+)$/.exec(a.pump_setting || '') || [];
    const setting = `${this._t(MODES[mode] || '')}, ${(level || '').toUpperCase()}`;
    const count = Number.isFinite(a.open_valves) ? a.open_valves : a.valves;
    const valves = Number.isFinite(a.open_valves) ? this._t('{n} of {m} valves open', {n: a.open_valves, m: a.valves}) : this._t('{n} open valves assumed', {n: a.valves});
    const status = now ? `<b>≈ ${this._number(now[0], 2)} m³/h</b><b>≈ ${this._number(now[1], 1)} m</b><span>(${this._number(now[1] * 0.0981, 2)} bar)</span><span>${esc(valves)}</span>`
      : flow === 0 ? `<b>${esc(this._t('Pump off'))}</b><span>${esc(valves)}</span>`
        : `<b>${esc(this._t('No flow value'))}</b><span>${esc(reasonText(this._hass, state, this._config.panel_language) || '')}</span>`;
    const legend = [['pump', `${this._t('Pump')}: ${setting}`], circuit.length && ['circuit', this._t('Pipes with {n} open valves', {n: count})],
      now && ['now', this._t('Now')], readings.length && ['reading', this._t('Read on the pump display in the house the model was measured in; the number is the open valves')]].filter(Boolean)
      .map(([kind, text]) => `<span><svg viewBox="0 0 18 12" aria-hidden="true">${['pump', 'circuit'].includes(kind) ? `<line class="${kind}" x1="0" x2="18" y1="6" y2="6"/>` : this._mark(kind, 9, 6)}</svg>${esc(text)}</span>`).join('');
    patch(this.shadowRoot, `<style>
      :host{display:block}
      ha-card{display:block;padding:var(--ha-space-4,16px)}
      h2{margin:0 0 var(--ha-space-2,8px);font-size:var(--ha-font-size-l);font-weight:var(--ha-font-weight-medium)}
      .now-values{display:flex;flex-wrap:wrap;gap:0 var(--ha-space-4,16px);align-items:baseline;margin-bottom:var(--ha-space-2,8px);cursor:pointer}
      .now-values b{font-size:var(--ha-font-size-xl);font-weight:var(--ha-font-weight-medium)}.now-values span{color:var(--secondary-text-color)}
      .legend{display:grid;gap:var(--ha-space-1,4px);margin-top:var(--ha-space-2,8px);font-size:var(--ha-font-size-s);color:var(--secondary-text-color)}
      .legend span{display:grid;grid-template-columns:18px 1fr;gap:var(--ha-space-2,8px);align-items:center}.legend svg{width:18px;height:12px}
      .chart{width:100%;height:auto;display:block}
      .grid{stroke:var(--divider-color,currentColor);stroke-opacity:.6}
      .label{fill:var(--secondary-text-color);font-size:var(--ha-font-size-s)}.axis{fill:var(--secondary-text-color);font-size:var(--ha-font-size-m)}
      .pump,.circuit{fill:none;stroke-width:2.5;stroke:var(--primary-color)}.circuit{stroke:var(--success-color,#43a047)}
      .now{fill:var(--accent-color,#ff9800);stroke:var(--card-background-color,#fff);stroke-width:2}
      .reading{stroke:var(--secondary-text-color);stroke-opacity:.7;stroke-width:1.5;fill:none}
    </style><ha-card><h2>${esc(this._t('Pump FR2'))}</h2><div class="now-values" role="button" tabindex="0" data-more-info>${status}</div>${
      pump.length > 1 ? this._chart(pump, circuit, readings, now) : ''}<div class="legend">${legend}</div></ha-card>`);
    const more = this.shadowRoot.querySelector?.('[data-more-info]');
    if (more && !more.__bound) {
      more.__bound = true;
      const open = () => this.dispatchEvent(new CustomEvent('hass-more-info', {detail: {entityId: this._config.entity}, bubbles: true, composed: true}));
      more.addEventListener('click', open);
      more.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); open(); } });
    }
  }
  _mark(kind, x, y) {
    return kind === 'now' ? `<circle class="now" cx="${x}" cy="${y}" r="6"/>` : `<path class="reading" d="M${x - 4},${y - 4}l8,8m0,-8l-8,8"/>`;
  }
  _chart(pump, circuit, readings, now) {
    const W = Math.max(240, this._width || DEFAULT_W), H = Math.min(MAX_H, Math.max(200, Math.round(W * 0.6)));
    // The axes follow the setting and the readings, not the valves, so the picture stays still when one closes.
    const ax = zeroAxis(Math.min(pump.at(-1)[0], Math.max(2, ...readings.map(r => r[1] * 1.2), now ? now[0] * 1.2 : 0)), W < 400 ? 5 : 10);
    const line = until(pump, ax.high);
    const ay = zeroAxis(Math.max(...line.map(p => p[1]), ...readings.map(r => r[2])) * 1.15, 5);
    const r1 = v => Math.round(v * 10) / 10;
    const px = x => r1(PAD.left + x / ax.high * (W - PAD.left - PAD.right)), py = y => r1(H - PAD.bottom - y / ay.high * (H - PAD.top - PAD.bottom));
    const path = (kind, list) => list.length > 1 ? `<polyline class="${kind}" clip-path="url(#plot)" points="${list.map(p => `${px(p[0])},${py(p[1])}`).join(' ')}"/>` : '';
    const grid = ax.ticks.map(x => `<line class="grid" x1="${px(x)}" x2="${px(x)}" y1="${PAD.top}" y2="${H - PAD.bottom}"/><text class="label" x="${px(x)}" y="${H - PAD.bottom + 15}" text-anchor="middle">${x}</text>`).join('')
      + ay.ticks.map(y => `<line class="grid" x1="${PAD.left}" x2="${W - PAD.right}" y1="${py(y)}" y2="${py(y)}"/><text class="label" x="${PAD.left - 6}" y="${py(y) + 4}" text-anchor="end">${y}</text>`).join('');
    const marks = readings.map(([n, q, h]) => `${this._mark('reading', px(q), py(h))}<text class="label" data-reading="${n}" x="${px(q) + CHAR_W}" y="${py(h) + 16}">${n}</text>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(this._t('Head over flow of pump FR2'))}"><defs><clipPath id="plot"><rect x="${PAD.left}" y="${PAD.top}" width="${W - PAD.left - PAD.right}" height="${H - PAD.top - PAD.bottom}"/></clipPath></defs>${grid}${
      path('circuit', circuit)}${path('pump', line)}${marks}${now ? this._mark('now', px(now[0]), py(now[1])) : ''}<text class="axis" x="${(PAD.left + W - PAD.right) / 2}" y="${H - 6}" text-anchor="middle">${esc(this._t('flow [m³/h]'))}</text><text class="axis" transform="translate(12 ${(PAD.top + H - PAD.bottom) / 2}) rotate(-90)" text-anchor="middle">${esc(this._t('head [m]'))}</text></svg>`;
  }
}
