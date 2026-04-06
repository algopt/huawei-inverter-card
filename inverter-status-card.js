/**
 * Huawei Inverter Status Card
 * A custom Lovelace card for Home Assistant
 * Tracks sensor.inverter_device_status — shows last 50 state changes
 *
 * INSTALLATION:
 *  1. Copy this file to /config/www/inverter-status-card.js
 *  2. In HA → Settings → Dashboards → Resources → Add resource:
 *       URL:  /local/inverter-status-card.js
 *       Type: JavaScript module
 *  3. Add a Manual card to your dashboard with this YAML:
 *       type: custom:inverter-status-card
 *       entity: sensor.inverter_device_status   # optional override
 *       hours: 720                               # history window in hours (default 30 days)
 *       max_events: 50                           # max events to show
 */

class InverterStatusCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._history = [];
    this._current = null;
    this._unsubscribe = null;
    this._outageIndex = 0;
  }

  setConfig(config) {
    this._config = {
      entity: config.entity || 'sensor.inverter_device_status',
      hours: config.hours || 720,
      max_events: config.max_events || 50,
    };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    const state = hass.states[this._config.entity];
    if (!state) return;

    // Only re-fetch if state actually changed or first load
    const newState = state.state;
    const newChanged = state.last_changed;
    if (this._current?.state === newState && this._current?.last_changed === newChanged) return;

    this._current = state;
    this._updateCurrentStatus(state);

    // Fetch history on first load or state change
    if (!this._historyLoaded || this._lastState !== newState) {
      this._lastState = newState;
      this._fetchHistory(hass);
    }
  }

  async _fetchHistory(hass) {
    const entity = this._config.entity;
    const since = new Date(Date.now() - this._config.hours * 3600 * 1000).toISOString();
    const el = this.shadowRoot.getElementById('events-list');
    try {
      // Fetch a broad window, end_time=now ensures we always get the most recent data
      const now = new Date().toISOString();
      const history = await hass.callApi(
        'GET',
        `history/period/${since}?filter_entity_id=${entity}&end_time=${encodeURIComponent(now)}&no_attributes=true`
      );
      const states = (history && history[0]) || [];
      this._history = this._extractChanges(states);
      this._historyLoaded = true;
      this._renderEvents();
      this._renderMetrics();
      this._renderFooter();
    } catch (e) {
      if (el) el.innerHTML = `<div class="placeholder">Could not load history: ${e.message}</div>`;
    }
  }

  _extractChanges(states) {
    const changes = [];
    let prev = null;
    for (const s of states) {
      if (!prev || s.state !== prev.state) {
        changes.push({ state: s.state, ts: new Date(s.last_changed || s.last_updated) });
        prev = s;
      }
    }
    return changes.reverse().slice(0, this._config.max_events);
  }

  _stateClass(state) {
    const s = (state || '').toLowerCase();
    if (s === 'on-grid') return 'ongrid';
    if (s.includes('fault') || s.includes('error') || s.includes('alarm')) return 'fault';
    if (s.includes('off-grid') || s.includes('discharge') || s === 'off grid') return 'offgrid';
    if (s.includes('charg')) return 'charging';
    if (s.includes('standby') || s.includes('sleep')) return 'standby';
    return 'unknown';
  }

  _stateLabel(state) {
    const map = {
      'on-grid': 'On Grid',
      'off-grid': 'Off Grid',
      'battery charging': 'Charging',
      'battery discharging': 'Discharging',
      'standby': 'Standby',
      'fault': 'Fault',
    };
    const k = (state || '').toLowerCase();
    return map[k] || (state ? state.charAt(0).toUpperCase() + state.slice(1) : 'Unknown');
  }

  _fmtTime(date) {
    return date.toLocaleString(undefined, {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false
    });
  }

  _fmtDuration(ms) {
    if (ms < 0 || isNaN(ms)) return '';
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60), rs = s % 60;
    if (m < 60) return `${m}m ${rs}s`;
    const h = Math.floor(m / 60), rm = m % 60;
    return `${h}h ${rm}m`;
  }

  _updateCurrentStatus(state) {
    const el = this.shadowRoot.getElementById('current-status');
    if (!el) return;
    const cls = this._stateClass(state.state);
    el.className = `current-badge ${cls}`;
    el.textContent = this._stateLabel(state.state);

    const ts = this.shadowRoot.getElementById('last-changed');
    if (ts) ts.textContent = this._fmtTime(new Date(state.last_changed));
  }

  _renderOutageDetail() {
    const outages = this._outages || [];
    const lastOutageEl = this.shadowRoot.getElementById('m-last-outage');
    const lastOutageDurEl = this.shadowRoot.getElementById('m-last-outage-dur');
    const outageNav = this.shadowRoot.getElementById('m-outage-nav');
    if (!lastOutageEl) return;
    if (!outages.length) {
      lastOutageEl.textContent = 'None recorded';
      if (lastOutageDurEl) lastOutageDurEl.textContent = '';
      if (outageNav) outageNav.textContent = '';
      return;
    }
    const o = outages[this._outageIndex];
    const idx = this._history.indexOf(o);
    const prev = idx > 0 ? this._history[idx - 1] : null;
    const dur = prev ? this._fmtDuration(prev.ts - o.ts) : '—';
    lastOutageEl.textContent = this._fmtTime(o.ts);
    if (lastOutageDurEl) lastOutageDurEl.textContent = `${this._stateLabel(o.state)} · ${dur}`;
    if (outageNav) outageNav.textContent = outages.length > 1 ? `${this._outageIndex + 1} / ${outages.length}` : '';
  }

  _renderFooter() {
    const el = this.shadowRoot.getElementById('events-footer');
    if (!el || !this._history.length) return;
    const newest = this._history[0].ts;
    const oldest = this._history[this._history.length - 1].ts;
    const fmt = d => d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    el.textContent = `${this._history.length} events shown · ${fmt(oldest)} → ${fmt(newest)}`;
  }

  _isOutage(state) {
    const s = (state || '').toLowerCase();
    return s.includes('off-grid') || s.includes('shutdown');
  }

  _renderMetrics() {
    const outages = this._history.filter(e => this._isOutage(e.state));
    const faults  = this._history.filter(e => this._stateClass(e.state) === 'fault');

    const outageEl = this.shadowRoot.getElementById('m-outages');
    if (outageEl) outageEl.textContent = outages.length;

    const faultEl = this.shadowRoot.getElementById('m-faults');
    if (faultEl) faultEl.textContent = faults.length;

    this._outages = outages;
    this._outageIndex = 0;
    this._renderOutageDetail();

    const outageBox = this.shadowRoot.getElementById('metric-outage-box');
    if (outageBox && !outageBox._wired) {
      outageBox._wired = true;
      outageBox.style.cursor = outages.length ? 'pointer' : 'default';
      outageBox.addEventListener('click', () => {
        if (!this._outages.length) return;
        this._outageIndex = (this._outageIndex + 1) % this._outages.length;
        this._renderOutageDetail();
      });
    }
  }

  _renderEvents() {
    const list = this.shadowRoot.getElementById('events-list');
    if (!list) return;
    if (!this._history.length) {
      list.innerHTML = `<div class="placeholder">No state changes found in the last ${this._config.hours / 24} days.</div>`;
      return;
    }
    let html = '';
    for (let i = 0; i < this._history.length; i++) {
      const e = this._history[i];
      const prev = this._history[i - 1];
      const dur = prev ? this._fmtDuration(prev.ts - e.ts) : '';
      const cls = this._stateClass(e.state);
      html += `
        <div class="event-row">
          <div class="dot ${cls}"></div>
          <div class="event-content">
            <span class="event-state ${cls}">${this._stateLabel(e.state)}</span>
            <span class="event-time">${this._fmtTime(e.ts)}</span>
          </div>
          ${dur ? `<div class="event-duration">${dur}</div>` : ''}
        </div>`;
    }
    list.innerHTML = html;
  }

  _downloadLog() {
    if (!this._history.length) return;
    const entity = this._config.entity;
    const now = new Date();
    const lines = [
      `Inverter Status Log`,
      `Entity:    ${entity}`,
      `Generated: ${this._fmtTime(now)}`,
      `Events:    ${this._history.length}`,
      ``,
      `${'Timestamp'.padEnd(26)}${'State'.padEnd(42)}Duration`,
      `${'-'.repeat(80)}`,
    ];
    for (let i = 0; i < this._history.length; i++) {
      const e = this._history[i];
      const prev = this._history[i - 1];
      const dur = prev ? this._fmtDuration(prev.ts - e.ts) : '—';
      const ts = this._fmtTime(e.ts).padEnd(26);
      const state = this._stateLabel(e.state).padEnd(42);
      lines.push(`${ts}${state}${dur}`);
    }
    lines.push('');
    lines.push(`${'-'.repeat(80)}`);
    lines.push(`End of log`);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = now.toISOString().slice(0, 10);
    a.href = url;
    a.download = `inverter-log-${dateStr}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; font-family: var(--primary-font-family, sans-serif); }
        .card {
          background: var(--card-background-color, #fff);
          border-radius: var(--ha-card-border-radius, 12px);
          box-shadow: var(--ha-card-box-shadow, 0 2px 8px rgba(0,0,0,0.1));
          overflow: hidden;
        }
        .card-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 14px 16px 0;
        }
        .card-title {
          font-size: 13px; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase;
          color: var(--secondary-text-color, #888);
        }
        .refresh-btn {
          background: none; border: 1px solid var(--divider-color, #e0e0e0);
          border-radius: 6px; color: var(--secondary-text-color, #888);
          cursor: pointer; font-size: 12px; padding: 3px 10px;
        }
        .refresh-btn:hover { background: var(--secondary-background-color, #f5f5f5); }

        /* Status section */
        .status-section {
          display: flex; align-items: center; gap: 12px;
          padding: 12px 16px 14px;
          border-bottom: 1px solid var(--divider-color, #e8e8e8);
        }
        .current-badge {
          display: inline-flex; align-items: center; gap: 6px;
          font-size: 18px; font-weight: 600; padding: 5px 14px;
          border-radius: 99px; letter-spacing: 0.01em;
        }
        .current-badge::before {
          content: ''; display: inline-block; width: 9px; height: 9px; border-radius: 50%;
        }
        .current-badge.ongrid    { background: #e8f5e9; color: #2e7d32; }
        .current-badge.ongrid::before { background: #43a047; box-shadow: 0 0 0 3px #c8e6c9; }
        .current-badge.offgrid   { background: #fff3e0; color: #e65100; }
        .current-badge.offgrid::before { background: #fb8c00; }
        .current-badge.fault     { background: #ffebee; color: #c62828; }
        .current-badge.fault::before { background: #e53935; animation: pulse 1.2s infinite; }
        .current-badge.charging  { background: #e3f2fd; color: #1565c0; }
        .current-badge.charging::before { background: #1e88e5; }
        .current-badge.standby   { background: #f3e5f5; color: #6a1b9a; }
        .current-badge.standby::before { background: #8e24aa; }
        .current-badge.unknown   { background: var(--secondary-background-color, #f5f5f5); color: var(--secondary-text-color, #888); }
        .current-badge.unknown::before { background: #aaa; }
        @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.3; } }

        .status-meta { flex: 1; }
        .status-meta .meta-label { font-size: 11px; color: var(--secondary-text-color, #888); }
        .status-meta .meta-value { font-size: 13px; color: var(--primary-text-color, #212121); margin-top: 1px; }

        /* Metrics */
        .metrics {
          display: grid; grid-template-columns: 1fr 1fr 2fr;
          gap: 1px; background: var(--divider-color, #e8e8e8);
          border-bottom: 1px solid var(--divider-color, #e8e8e8);
        }
        .metric {
          background: var(--card-background-color, #fff);
          padding: 10px 16px;
        }
        .metric .m-label { font-size: 11px; color: var(--secondary-text-color, #888); margin-bottom: 2px; }
        .metric .m-value { font-size: 22px; font-weight: 600; color: var(--primary-text-color, #212121); }
        .metric .m-value-sm { font-size: 13px; font-weight: 600; color: var(--primary-text-color, #212121); margin-top: 2px; }
        .metric .m-sub { font-size: 11px; color: var(--secondary-text-color, #888); margin-top: 1px; }
        .metric-outage .m-value { color: #e65100; }

        /* Events list */
        .events-list { max-height: 480px; overflow-y: auto; }
        .event-row {
          display: flex; align-items: center; gap: 10px;
          padding: 9px 16px;
          border-bottom: 1px solid var(--divider-color, #f0f0f0);
          transition: background 0.15s;
        }
        .event-row:last-child { border-bottom: none; }
        .event-row:hover { background: var(--secondary-background-color, #f9f9f9); }
        .dot {
          width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
        }
        .dot.ongrid   { background: #43a047; }
        .dot.offgrid  { background: #fb8c00; }
        .dot.fault    { background: #e53935; }
        .dot.charging { background: #1e88e5; }
        .dot.standby  { background: #8e24aa; }
        .dot.unknown  { background: #aaa; }

        .event-content { flex: 1; display: flex; flex-direction: column; gap: 1px; }
        .event-state { font-size: 13px; font-weight: 500; color: var(--primary-text-color, #212121); }
        .event-state.ongrid   { color: #2e7d32; }
        .event-state.offgrid  { color: #e65100; }
        .event-state.fault    { color: #c62828; }
        .event-state.charging { color: #1565c0; }
        .event-state.standby  { color: #6a1b9a; }
        .event-time { font-size: 11px; color: var(--secondary-text-color, #888); }
        .event-duration { font-size: 11px; color: var(--secondary-text-color, #aaa); text-align: right; min-width: 50px; }

        .placeholder { padding: 28px 16px; text-align: center; font-size: 13px; color: var(--secondary-text-color, #888); }
        .events-footer { padding: 8px 16px; font-size: 11px; color: var(--secondary-text-color, #aaa); text-align: right; }
      </style>

      <ha-card class="card">
        <div class="card-header">
          <span class="card-title">⚡ Inverter Status</span>
          <div style="display:flex;gap:6px;">
            <button class="refresh-btn" id="download-btn">↓ Log</button>
            <button class="refresh-btn" id="refresh-btn">↻ Refresh</button>
          </div>
        </div>

        <div class="status-section">
          <span class="current-badge unknown" id="current-status">Loading…</span>
          <div class="status-meta">
            <div class="meta-label">Last changed</div>
            <div class="meta-value" id="last-changed">—</div>
          </div>
        </div>

        <div class="metrics">
          <div class="metric metric-outage">
            <div class="m-label">Grid outages</div>
            <div class="m-value" id="m-outages">—</div>
          </div>
          <div class="metric">
            <div class="m-label">Fault events</div>
            <div class="m-value" id="m-faults">—</div>
          </div>
          <div class="metric metric-wide" id="metric-outage-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div class="m-label">Outage detail <span style="font-size:10px;opacity:0.6;">(tap to cycle)</span></div>
              <div class="m-label" id="m-outage-nav" style="font-weight:500;"></div>
            </div>
            <div class="m-value-sm" id="m-last-outage">—</div>
            <div class="m-sub" id="m-last-outage-dur"></div>
          </div>
        </div>

        <div class="events-list" id="events-list">
          <div class="placeholder">Waiting for Home Assistant…</div>
        </div>

        <div class="events-footer" id="events-footer">Loading history…</div>
      </ha-card>
    `;

    this.shadowRoot.getElementById('refresh-btn').addEventListener('click', () => {
      this._historyLoaded = false;
      if (this._hass) this._fetchHistory(this._hass);
    });
    this.shadowRoot.getElementById('download-btn').addEventListener('click', () => {
      this._downloadLog();
    });
  }

  static getConfigElement() {
    return document.createElement('div');
  }

  static getStubConfig() {
    return { entity: 'sensor.inverter_device_status', hours: 720, max_events: 50 };
  }

  getCardSize() { return 6; }
}

customElements.define('inverter-status-card', InverterStatusCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: 'inverter-status-card',
  name: 'Inverter Status Card',
  description: 'Tracks Huawei inverter state changes with timeline and metrics.',
});
