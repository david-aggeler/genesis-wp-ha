import {demandKey, enumLabel, language} from './labels.js';
import {translate} from './texts.js';
import {registerCard} from './register-card.js';
import {morph, patch} from './patch.js';
import {BAND_COLORS, MEAN_BANDS, RUN_BANDS, bandFor} from './overview-bands.js';

const NAME = 'Compressor and buffer overview';
const DAY = 86_400;
const HISTORY_REFRESH = 60;
// Entities from one 30-second poll can be recorded a fraction of a second apart.
const DEMAND_SKEW = 1;
const WIDTH = 840;
const COMPRESSOR = 'dinput_199';
const DEMAND = 'input_1';
const GRID = 'input_82';
const FR2 = 'dinput_209';
const ROOM_HEAT = 'derived_heat_to_rooms';
const BUFFER = [
  ['input_41', 'T31 buffer', '#50a0cb', ''],
  ['input_12', 'T33 supply', '#8e6cc0', ''],
  ['input_147', 'Circuit 2 set point', '#5fb88a', '6 4'],
  ['input_68', 'Charge set point', '#d4a14d', '6 4'],
];
const MODE_HISTORY_KEYS = [COMPRESSOR, DEMAND, FR2, GRID];
const NUMERIC_HISTORY_KEYS = [...BUFFER.map(([key]) => key), ROOM_HEAT];
const HISTORY_KEYS = [...MODE_HISTORY_KEYS, ...NUMERIC_HISTORY_KEYS];
const MINUTES = new Map([
  ['μs', 1 / 60e6], ['ms', 1 / 60e3], ['s', 1 / 60], ['min', 1],
  ['h', 60], ['d', 1440], ['w', 10080],
]);
const KWH = new Map([
  ['mWh', 1e-6], ['Wh', 1e-3], ['kWh', 1], ['MWh', 1e3], ['GWh', 1e6], ['TWh', 1e9],
  ['J', 1 / 3.6e6], ['kJ', 1 / 3600], ['MJ', 1 / 3.6], ['GJ', 1e3 / 3.6],
  ['cal', 4.184 / 3.6e6], ['kcal', 4.184 / 3600], ['Mcal', 4.184 / 3.6], ['Gcal', 4184 / 3.6],
  ['thm', 1.054804e8 / 3.6e6],
]);
const KW = new Map([
  ['mW', 1e-6], ['W', 1e-3], ['kW', 1], ['MW', 1e3], ['GW', 1e6], ['TW', 1e9],
  ['BTU/h', 0.29307107 / 1000],
]);

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function scaled(value, factors, unit, target) {
  const reading = number(value);
  const factor = factors.get(unit ?? target);
  if (reading === null || factor === undefined) return null;
  return number(reading * factor / factors.get(target));
}

function temperature(value, unit) {
  const reading = number(value);
  if (reading === null) return null;
  switch (unit ?? '°C') {
    case '°C': return reading;
    case '°F': return (reading - 32) * 5 / 9;
    case 'K': return reading - 273.15;
    default: return null;
  }
}

function historyPoints(rows, start, end, convert) {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row => {
    const time = number(row?.lu ?? row?.lc);
    return time === null || time > end || typeof row.s !== 'string'
      ? [] : [{time: Math.max(start, time), state: convert(row.s, row.a?.unit_of_measurement)}];
  }).sort((a, b) => a.time - b.time);
}

function atTime(points, time) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (points[mid].time <= time) low = mid + 1;
    else high = mid;
  }
  return points[low - 1]?.state;
}

function runs(points, demand, start, end) {
  const result = [];
  let previous;
  let open;
  for (const {state, time} of points) {
    if (state === 'on' && previous !== 'on') {
      const completeStart = previous === 'off' && time > start;
      const modeTime = time === start ? time : time + DEMAND_SKEW;
      open = {time, completeStart, mode: demandKey(atTime(demand, modeTime))};
    } else if (state !== 'on' && open) {
      result.push(segment(open, time, state === 'off'));
      open = undefined;
    }
    previous = state;
  }
  if (open) result.push(segment(open, end, false));
  return result;
}

const bandText = band => band?.replaceAll('_', ' ');

function segment(open, end, completeEnd) {
  const minutes = (end - open.time) / 60;
  const mode = open.mode;
  let label = 'Unscored';
  let color = 'currentColor';
  if (mode === 'hot_water') label = mode;
  // The daily tracker classifies known non-hot-water demand as heating.
  if (mode && !['hot_water', 'unknown', 'unavailable'].includes(mode) && open.completeStart && completeEnd) {
    const band = bandFor(minutes, RUN_BANDS);
    label = bandText(band);
    color = BAND_COLORS[band];
  }
  return {start: open.time, end, label, color};
}

function linePath(points, x, y, end) {
  let path = '';
  let previous = null;
  for (const {time, state: value} of points) {
    if (previous !== null) path += `H${x(time)}`;
    if (value !== null) path += previous === null ? `M${x(time)},${y(value)}` : `V${y(value)}`;
    previous = value;
  }
  if (previous !== null) path += `H${x(end)}`;
  return path;
}

function binaryValue(state) {
  if (state === 'on') return 1;
  if (state === 'off') return 0;
  return null;
}
const STYLES = `
  :host {display:block;color:var(--primary-text-color);}
  header {display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:16px 16px 0;}
  header h2 {margin:0;font-size:1.4rem;font-weight:400;}
  .body {padding:16px;display:grid;gap:20px;}
  .tiles {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px;}
  .tile {border:1px solid var(--divider-color);border-radius:10px;padding:10px 12px;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:4px;}
  .tile h3 {font-size:.88rem;font-weight:500;margin:0 0 4px;color:var(--secondary-text-color);}
  .metric {display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:0 6px;font-variant-numeric:tabular-nums;}
  .metric > * {min-width:0;overflow-wrap:anywhere;}
  .metric strong {white-space:nowrap;margin-inline-start:auto;}
  .metric:first-of-type strong {font-size:1.2rem;}
  .caption {font-size:.8rem;color:var(--secondary-text-color);}
  .unavailable {color:var(--secondary-text-color);}
  [data-entity] {cursor:pointer;}
  [data-entity]:focus-visible {outline:2px solid var(--primary-color);outline-offset:1px;}
  .lanes {display:grid;gap:5px;position:relative;}
  .lanes h2 {margin:0 0 4px;font-size:1rem;font-weight:600;}
  .lanes h3 {margin:0;font-size:.9rem;font-weight:500;}
  .lane-status {margin-inline-start:.5em;color:var(--secondary-text-color);font-size:.8em;}
  svg {display:block;width:100%;background:var(--secondary-background-color);border-radius:4px;}
  .gap {fill:none;stroke:var(--secondary-text-color);stroke-dasharray:3 2;vector-effect:non-scaling-stroke;}
  svg path {fill:none;stroke-width:2;vector-effect:non-scaling-stroke;}
  .axis,.legend {color:var(--secondary-text-color);font-size:.75rem;}
  .lanes {container-type:inline-size;}
  .axis {position:relative;height:1.6em;}
  .axis span {position:absolute;left:var(--tick);transform:translateX(-50%);white-space:nowrap;}
  .axis span:first-child {transform:none;}
  .axis span:last-child {transform:translateX(-100%);}
  @container (max-width: 340px) {
    .axis span:nth-child(2n) {display:none;}
  }
  @container (max-width: 200px) {
    .axis span:nth-child(3) {display:none;}
  }
  .legend {display:flex;flex-wrap:wrap;gap:8px;}
  .legend span {white-space:nowrap;}
  output {display:block;min-height:2.5em;color:var(--secondary-text-color);font-size:.85rem;}
`;

// DHF-REQ: genesis-wp-ha/requirement-31
class OverviewCard extends HTMLElement {
  setConfig(config) {
    // Lovelace adds the dispatch key before calling setConfig.
    if (!config || Object.keys(config).some(key => !['type', 'entry', 'title'].includes(key))
      || (config.type !== undefined && config.type !== 'custom:genesis-wp-overview-card')
      || ['entry', 'title'].some(key => config[key] !== undefined && typeof config[key] !== 'string')) {
      throw new Error('Overview card accepts entry and title');
    }
    if (this.config?.entry !== config.entry) this.hoverFraction = undefined;
    this.config = config;
    if (!this.shadowRoot) {
      this.attachShadow({mode: 'open'});
      this.shadowRoot.addEventListener('click', event => this.openEntity(event));
      this.shadowRoot.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') this.openEntity(event);
      });
      this.shadowRoot.addEventListener('pointermove', event => this.readHistory(event));
    }
    this.update();
  }

  connectedCallback() {
    this.refreshTimer = setInterval(() => this.update(), HISTORY_REFRESH * 1000);
    this.update();
  }

  disconnectedCallback() {
    clearInterval(this.refreshTimer);
  }

  static getStubConfig() { return {}; }

  static getConfigForm() {
    return {schema: [
      {name: 'entry', selector: {config_entry: {integration: 'genesis_wp'}}},
      {name: 'title', selector: {text: {}}},
    ]};
  }

  getCardSize() { return 8; }

  // DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-248
  text(english) { return translate(language(this._hass), english); }

  set hass(value) {
    this._hass = value;
    this.update();
  }

  update() {
    if (!this.config || !this._hass) return;
    this.entities = this.resolveEntities();
    const ids = HISTORY_KEYS.map(key => this.entities.get(key)?.id);
    const signature = JSON.stringify(ids);
    const now = Date.now() / 1000;
    if (signature !== this.historySignature) {
      this.historySignature = signature;
      this.history = undefined;
      this.pending?.expire();
      this.pending = undefined;
      // Responses to requests for the previous entity set are never published.
      this.publishedSequence = this.requestSequence ?? 0;
      this.requestedAt = undefined;
      this.historyFailed = false;
      this.hoverFraction = undefined;
    }
    const due = this.requestedAt === undefined
      || now - this.requestedAt >= HISTORY_REFRESH || now < this.requestedAt;
    if (due && this.pending) {
      // A request still unsettled after a full interval counts as failed; its settled group is
      // published and the next request starts now (ac-151).
      const stalled = this.pending;
      this.pending = undefined;
      stalled.expire();
    }
    if (this.isConnected && ids.some(Boolean) && !this.pending && due) {
      this.requestedAt = now;
      this.loadHistory(now);
    }
    this.render();
  }

  resolveEntities() {
    const {devices = {}, entities = {}, states = {}} = this._hass;
    const entry = this.config.entry || Object.values(devices).flatMap(device => device.identifiers ?? [])
      .find(([domain, identifier]) => domain === 'genesis_wp' && !identifier.includes('_'))?.[1];
    const matches = new Map();
    if (!entry) return matches;
    for (const [id, entity] of Object.entries(entities)) {
      const state = states[id];
      const key = state?.attributes?.register;
      if (!key || entity.disabled_by) continue;
      if (devices[entity.device_id]?.identifiers?.some(([domain, identifier]) =>
        domain === 'genesis_wp' && (identifier === entry || identifier.startsWith(`${entry}_`)))) {
        matches.set(key, {id, state});
      }
    }
    return matches;
  }

  async loadHistory(end) {
    this.requestSequence = (this.requestSequence ?? 0) + 1;
    const request = {sequence: this.requestSequence};
    const deadline = new Promise((_, reject) => {
      request.expire = () => reject(new Error('Recorder request did not settle'));
    });
    deadline.catch(() => {});
    this.pending = request;
    const start = end - DAY;
    const read = async (keys, compact) => {
      const entityIds = keys.flatMap(key => {
        const id = this.entities.get(key)?.id;
        return id ? [id] : [];
      });
      if (!entityIds.length) return null;
      return this._hass.callWS({
        type: 'history/history_during_period',
        start_time: new Date(start * 1000).toISOString(),
        end_time: new Date(end * 1000).toISOString(),
        entity_ids: entityIds,
        minimal_response: compact,
        no_attributes: compact,
        significant_changes_only: false,
      });
    };
    // Full numeric rows retain the unit per sample and Recorder's attribute-only changes.
    const bounded = keys => Promise.race([read(keys, keys === MODE_HISTORY_KEYS), deadline]);
    const [modes, measurements] = await Promise.allSettled([
      bounded(MODE_HISTORY_KEYS), bounded(NUMERIC_HISTORY_KEYS),
    ]);
    if (this.pending === request) this.pending = undefined;
    // A newer request's result already shown takes precedence over this one.
    if (request.sequence <= (this.publishedSequence ?? 0)) return;
    this.publishedSequence = request.sequence;
    const modesFailed = modes.status === 'rejected';
    const measurementsFailed = measurements.status === 'rejected';
    this.historyFailed = modesFailed || measurementsFailed;
    if (modes.value || measurements.value) {
      const data = {...modes.value, ...measurements.value};
      const series = new Map(HISTORY_KEYS.map(key => {
        const convert = key === ROOM_HEAT ? (value, unit) => scaled(value, KW, unit, 'kW')
          : key === FR2 ? binaryValue
          : MODE_HISTORY_KEYS.includes(key) ? value => value : temperature;
        return [key, historyPoints(data[this.entities.get(key)?.id], start, end, convert)];
      }));
      this.history = {start, end, series};
    } else {
      this.history = undefined;
    }
    this.render();
  }

  openEntity(event) {
    const target = event.target?.closest?.('[data-entity]');
    if (!target?.dataset?.entity) return;
    event.preventDefault?.();
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      detail: {entityId: target.dataset.entity}, bubbles: true, composed: true,
    }));
  }

  entityAttributes(key, link = key) {
    const entity = this.entities.get(key);
    return entity ? ` data-entity="${escape(entity.id)}" data-link="${escape(link)}" tabindex="0" role="link"` : '';
  }

  // DHF-REQ: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-198
  // DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
  enumState(register, state) {
    if (!state || state === 'unavailable') return this.stateWord();
    const entity = this.entities.get(register);
    return entity ? enumLabel(this._hass, {...entity.state, entity_id:entity.id}, state) : this.stateWord();
  }

  // DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-217
  hotWaterLabel() {
    // The metric and legend remain meaningful when demand is disabled.
    return this._hass.localize?.('component.genesis_wp.entity.sensor.input_first_prioritised_demand.state.hot_water')
      || this.enumState(DEMAND, 'hot_water');
  }

  stateWord(state) {
    const key = state === 'unknown' ? 'unknown' : 'unavailable';
    return this._hass.localize?.(`state.default.${key}`) || (key === 'unknown' ? 'Unknown' : 'Unavailable');
  }

  metric(key, label, unit = '', options = {}) {
    const register = `derived_${key}`;
    const state = this.entities.get(register)?.state;
    const raw = state?.state;
    const value = options.factors
      ? scaled(raw, options.factors, state?.attributes.unit_of_measurement, unit)
      : number(raw);
    const canonical = state?.attributes.band;
    const band = value !== null && options.bands?.some(([, label]) => label === canonical)
      ? canonical : undefined;
    const display = value === null ? this.stateWord(raw)
      : `${options.decimals === undefined ? value : value.toFixed(options.decimals)}${unit ? ` ${unit}` : ''}`;
    const color = band ? BAND_COLORS[band] : value > 0 && options.alert ? BAND_COLORS.bad : undefined;
    return this.valueRow(register, label, display, color, bandText(band), value === null);
  }

  valueRow(register, label, display, color, caption, unavailable = false) {
    return `<div class="metric"${this.entityAttributes(register, `tile:${register}:${label}`)}><span>${escape(this.text(label))}</span>
      <strong${unavailable ? ' class="unavailable"' : ''}${color ? ` style="color:${color}"` : ''}>${escape(display)}</strong>
      ${caption ? `<span class="caption">${escape(this.text(caption))}</span>` : ''}</div>`;
  }

  tiles() {
    const tile = (title, rows, primaryRegister) => {
      const id = this.entities.get(primaryRegister)?.id;
      const clickTarget = id ? ` data-entity="${escape(id)}"` : '';
      return `<section class="tile"${clickTarget}><h3>${escape(this.text(title))}</h3>${rows}</section>`;
    };
    const metric = (...args) => this.metric(...args);
    const rooms = this.entities.get('derived_heat_to_rooms_today')?.state;
    const coverage = number(rooms?.state) === null ? null : number(rooms?.attributes.coverage);
    const judgement = this.entities.get('derived_buffer_judgement')?.state;
    const reference = number(judgement?.attributes.reference_offset);
    const markers = new Map([
      ['keep', ['•', BAND_COLORS.good]],
      ['lower', ['↓', BAND_COLORS.warning]],
      ['raise', ['↑', BAND_COLORS.bad]],
    ]);
    // DHF-REQ: genesis-wp-ha/requirement-37 genesis-wp-ha/ac-248
    const [symbol, color] = markers.get(judgement?.state) ?? [];
    const marker = symbol ? `${symbol} ${this.enumState('derived_buffer_judgement', judgement.state)}`
      : this.stateWord(judgement?.state);
    return [
      tile('Starts today', metric('starts_today', 'Total') + metric('hot_water_starts_today', this.hotWaterLabel()),
        'derived_starts_today'),
      tile('Short heating runs', metric('short_heating_runs_today', 'Today', '', {alert: true}),
        'derived_short_heating_runs_today'),
      tile('Heating run length',
        metric('heating_run_minimum', 'Minimum', 'min', {bands: RUN_BANDS, factors: MINUTES}) +
        metric('heating_run_mean', 'Heating run mean', 'min', {bands: MEAN_BANDS, factors: MINUTES}) +
        metric('heating_run_maximum', 'Maximum', 'min', {bands: RUN_BANDS, factors: MINUTES}),
        'derived_heating_run_mean'),
      tile('Running hours', metric('running_hours_today', 'Today', 'h', {factors: MINUTES}),
        'derived_running_hours_today'),
      tile('Heat today',
        metric('heat_produced_today', 'Produced', 'kWh', {decimals: 1, factors: KWH}) +
        metric('heat_to_rooms_today', 'To the rooms', 'kWh', {decimals: 1, factors: KWH}) +
        this.valueRow('derived_heat_to_rooms_today', 'Coverage', coverage === null
          ? this.stateWord(rooms?.state) : `${coverage} %`),
        'derived_heat_produced_today'),
      tile('Buffer',
        metric('median_restart_margin_today', 'Median restart margin', 'K', {decimals: 1}) +
        this.valueRow('derived_buffer_judgement', 'Reference', reference === null
          ? this.stateWord(judgement?.state) : `${reference.toFixed(1)} K`) +
        this.valueRow('derived_buffer_judgement', 'Judgement', marker, color, undefined, !color) +
        metric('curve_gap', 'Curve gap', 'K', {decimals: 1}),
        'derived_median_restart_margin_today'),
    ].join('');
  }

  timeLabel(time) {
    const timeZone = this._hass.config?.time_zone;
    return new Date(time * 1000).toLocaleTimeString(this._hass.locale?.language, {
      hour: '2-digit', minute: '2-digit', timeZone,
    });
  }

  strip() {
    if (!this.history) {
      return `<p>${this.text(this.historyFailed ? 'Recorder history unavailable'
        : this.pending ? 'Loading recorder history…' : 'No history entities available')}</p>`;
    }
    const {start, end, series} = this.history;
    const x = time => (WIDTH * (time - start) / DAY).toFixed(3);
    const lane = (english, height, contents, status) => {
      const title = this.text(english);
      return `<h3>${title}${status
      ? `<span class="lane-status">${escape(status)}</span>` : ''}</h3>
      <svg data-lane viewBox="0 0 ${WIDTH} ${height}" preserveAspectRatio="none"
        style="height:${height}px" aria-label="${title}">${contents}</svg>`;
    };
    const trace = (key, label, y, color, dash = '') =>
      `<path${this.entityAttributes(key)} aria-label="${escape(this.text(label))}" d="${linePath(series.get(key), x, y, end)}"
        stroke="${color}" stroke-dasharray="${dash}"/>`;
    const numericStatus = (...keys) => keys.some(key =>
      series.get(key).some(({state}) => state !== null)) ? undefined : this.stateWord();
    const range = (values, height) => {
      const {low, high} = values.reduce((bounds, value) => value === null ? bounds : ({
        low: Math.min(bounds.low, value), high: Math.max(bounds.high, value),
      }), {low: Infinity, high: -Infinity});
      return value => Number.isFinite(low) && high !== low
        ? (height - 4 - (height - 8) * (value - low) / (high - low)).toFixed(2) : height / 2;
    };
    const compressorPoints = series.get(COMPRESSOR);
    const compressorStatus = compressorPoints.some(({state}) => binaryValue(state) !== null)
      ? undefined : this.stateWord();
    const hotWater = escape(this.hotWaterLabel());
    const compressor = runs(compressorPoints, series.get(DEMAND), start, end).map(run =>
      `<rect class="run" x="${x(run.start)}" width="${x(start + run.end - run.start)}"
        fill="${run.color}" fill-opacity="${run.color === 'currentColor' ? 0.35 : 1}"
        y="3" height="18"${this.entityAttributes(COMPRESSOR, `run:${run.start}`)}>
        <title>${run.label === 'hot_water' ? hotWater : this.text(run.label)} · ${((run.end - run.start) / 60).toFixed(1)} min</title></rect>`).join('');
    const gapPoints = compressorPoints[0]?.time > start
      ? [{state: 'unavailable', time: start}, ...compressorPoints] : compressorPoints;
    const gaps = compressorStatus ? '' : gapPoints.map(({state, time}, index) => {
      const until = gapPoints[index + 1]?.time ?? end;
      if (binaryValue(state) !== null || until <= time) return '';
      return `<rect class="gap" x="${x(time)}" width="${x(start + until - time)}" y="3" height="18"
        aria-label="${escape(this.stateWord(state))}"><title>${escape(this.stateWord(state))}</title></rect>`;
    }).join('');
    // DHF-REQ: genesis-wp-ha/requirement-31 genesis-wp-ha/ac-199
    const blockLabel = escape(this.enumState(GRID, 'utility_block'));
    const grid = series.get(GRID);
    const gridStatus = grid.some(({state}) => this.entities.get(GRID)?.state.attributes.options?.includes(state)) ? undefined : this.stateWord();
    const blocks = grid.map(({state, time}, index) => {
      const until = grid[index + 1]?.time ?? end;
      if (state !== 'utility_block' || until <= time) return '';
      return `<rect x="${x(time)}" width="${x(start + until - time)}" y="3" height="18"
        fill="${BAND_COLORS.warning}"${this.entityAttributes(GRID, `block:${time}`)}>
        <title>${blockLabel}</title></rect>`;
    }).join('');
    const bufferScale = range(BUFFER.flatMap(([key]) =>
      series.get(key).map(({state}) => state)), 72);
    const heatScale = range([0, ...series.get(ROOM_HEAT).map(({state}) => state)], 56);
    const ticks = Array.from({length: 5}, (_, i) =>
      `<span style="--tick:${i * 25}%">${escape(this.timeLabel(start + i * DAY / 4))}</span>`);
    const swatch = (color, label) => `<span><span style="color:${color}" aria-hidden="true">●</span> ${label}</span>`;
    const bandLegend = [...RUN_BANDS].reverse().map(([, label]) => swatch(BAND_COLORS[label], this.text(bandText(label))));
    return `<section class="lanes" aria-label="${this.text('Last 24 hours')}">
      <h2>${this.text('Last 24 hours')}</h2>
      ${lane('Compressor', 24, compressor + gaps, compressorStatus)}
      ${lane('FR2', 24, trace(FR2, 'FR2', value => value ? 4 : 20, '#50a0cb'), numericStatus(FR2))}
      ${lane('Buffer [°C]', 72, BUFFER.map(([key, label, color, dash]) =>
        trace(key, label, bufferScale, color, dash)).join(''), numericStatus(...BUFFER.map(([key]) => key)))}
      ${lane('Heat to the rooms [kW]', 56, trace(ROOM_HEAT, 'Heat to the rooms', heatScale, '#5fb88a'), numericStatus(ROOM_HEAT))}
      ${lane(blockLabel, 24, blocks, gridStatus)}
      <div class="axis">${ticks.join('')}</div>
      <div class="legend">${bandLegend.join('')} ${swatch('currentColor', `${hotWater} / ${this.text('unscored')}`)}
        ${swatch(BAND_COLORS.warning, blockLabel)}</div>
      <div class="legend">${BUFFER.map(([key, label, color]) =>
        `<span${this.entityAttributes(key, `legend:${key}`)}>${swatch(color, this.text(label))}</span>`).join('')}</div>
      <output>${this.hoverMarkup()}</output>
      ${this.historyFailed ? `<p>${this.text('Recorder history refresh failed')}</p>` : ''}
      </section>`;
  }

  readHistory(event) {
    const lane = event.target?.closest?.('[data-lane]');
    if (!lane || !this.history) return;
    const bounds = lane.getBoundingClientRect();
    if (bounds.width <= 0) return;
    this.hoverFraction = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    this.renderHover();
  }

  renderHover() {
    const output = this.shadowRoot.querySelector('output');
    const markup = this.hoverMarkup();
    if (!output || output.innerHTML === markup) return;
    if (typeof document === 'undefined') {
      output.innerHTML = markup;
      return;
    }
    const template = document.createElement('template');
    template.innerHTML = markup;
    morph(output, template.content);
  }

  hoverMarkup() {
    if (!this.history || this.hoverFraction === undefined) return '';
    const {start, series} = this.history;
    const time = start + DAY * this.hoverFraction;
    const get = key => atTime(series.get(key), time);
    const reading = (value, unit) => value === null || value === undefined ? this.stateWord() : `${value.toFixed(1)} ${unit}`;
    const link = (key, label, value) =>
      `<span${this.entityAttributes(key, `hover:${key}`)}>${escape(this.text(label))} ${escape(value)}</span>`;
    const compressor = get(COMPRESSOR);
    return [
      escape(this.timeLabel(time)),
      link(COMPRESSOR, 'Compressor', binaryValue(compressor) === null ? this.stateWord(compressor) : this.text(compressor)),
      link(FR2, 'FR2', get(FR2) === null || get(FR2) === undefined ? this.stateWord() : this.text(get(FR2) ? 'on' : 'off')),
      ...BUFFER.map(([key, label]) => link(key, label, reading(get(key), '°C'))),
      link(ROOM_HEAT, 'Heat to the rooms', reading(get(ROOM_HEAT), 'kW')),
      link(GRID, 'Smart Grid', this.enumState(GRID, get(GRID))),
    ].join(' · ');
  }

  render() {
    const mode = this.entities.get(GRID)?.state.state;
    const warning = mode === 'utility_block' ? ` style="color:${BAND_COLORS.warning}"` : '';
    const markup = `<style>${STYLES}</style><ha-card>
      <header><h2>${escape(this.config.title || this.text(NAME))}</h2>
        <span${this.entityAttributes(GRID)}${warning}>Smart Grid · ${escape(this.enumState(GRID, mode))}</span>
      </header>
      <div class="body"><div class="tiles">${this.tiles()}</div>${this.strip()}</div></ha-card>`;
    const root = this.shadowRoot;
    const focused = root.activeElement;
    const link = focused?.getAttribute('data-link');
    const entityId = focused?.getAttribute('data-entity');
    if (patch(root, markup) === 'unchanged') {
      // Pointer updates patch only the output, independently of the root markup.
      if (this.history) this.renderHover();
      return;
    }
    if (link && (root.activeElement?.getAttribute('data-link') !== link
      || root.activeElement?.getAttribute('data-entity') !== entityId)) {
      const replacement = [...root.querySelectorAll('[data-link]')].find(node =>
        node.getAttribute('data-link') === link && node.getAttribute('data-entity') === entityId);
      replacement?.focus({preventScroll: true});
    }
  }
}

registerCard('genesis-wp-overview-card', OverviewCard, {name: NAME});
