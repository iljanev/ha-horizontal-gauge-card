// another-linear-gauge-card.js
// Home Assistant Custom Card - Linear Gauge with Needle

const DEFAULT_CONFIG = {
  min: 0,
  max: 100,
  card_pulse: true,
  card_pulse_msec: 5000,
  show_icon_left: true,
  double_line: false,
  show_icon_right: false,
  icon_right: null,
  icon_color_from_segment: false,
  icon_background_circle: true,
  show_last_updated: false,
  show_name: true,
  show_value: true,
  gradient: false,
  smooth_gradients: false,
  gradient_blend: 50,
  show_segment_labels: false,
  show_value_labels: false,
  segment_value_decimals: 0,
  segment_trim_zeros: false,
  needle: true,
  needle_pulse: true,
  needle_pulse_msec: 5000,
  needle_width: 20,
  needle_color: '#ffffff',
  icon_left_color: '#0000ff',
  icon_right_color: '#ff0000',
  needle_shadow: true,
  show_needle_label: false,
  decimals: 1,
  unit: null,
  gauge_thickness: null,
  needle_label_position: 'above',
  segment_label_position: 'below',
  value_label_position: 'below',
  name_font_size: null,
  value_font_size: null,
  label_font_size: null,
  tap_action: { action: 'more-info' },
  hold_action: { action: 'none' },
  double_tap_action: { action: 'none' }
};

function resolveCardConfig(config = {}) {
  const supplied = Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== undefined)
  );
  const resolved = {
    ...DEFAULT_CONFIG,
    tap_action: { ...DEFAULT_CONFIG.tap_action },
    hold_action: { ...DEFAULT_CONFIG.hold_action },
    double_tap_action: { ...DEFAULT_CONFIG.double_tap_action },
    ...supplied
  };

  if (config.segment_label_position && !config.value_label_position) {
    resolved.value_label_position = config.segment_label_position;
  }
  if (config.smooth_gradients === undefined && config.gradient !== undefined) {
    resolved.smooth_gradients = config.gradient;
  }

  return resolved;
}

class AnotherLinearGaugeCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = null;
    this._hass = null;
    this._rendered = false;

    // Cache for DOM elements to update during state changes
    this._elements = {
      value: null,
      needle: null,
      needleValue: null,
      stateIcon: null,
      rightStateIcon: null,
      iconLeft: null,
      iconRight: null,
      relativeTime: null,
      lastUpdatedSuffix: null,
      unavailable: null,
      card: null
    };

    this._handleAction = this._handleAction.bind(this);
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error('Entity is required');
    }

    this._config = Object.assign(
      {
        min: 0,
        max: 100,
        card_pulse: true,
        card_pulse_msec: 5000,
        orientation: 'horizontal',
        show_icon_left: true,
        double_line: false,
        show_icon_right: false,
        icon_right: null,
        show_name: true,
        show_value: true,
        gradient: false,
        show_segment_labels: false,
        show_value_labels: false,
        needle: true,
        needle_pulse: true,
        needle_pulse_msec: 5000,
        needle_width: 20,
        needle_color: '#ffffff',
        icon_left_color: '#0000ff',
        icon_right_color: '#ff0000',
        needle_shadow: true,
        show_needle_label: false,
        decimals: 1,
        unit: null,
        gauge_thickness: null,
        needle_label_position: 'above',
        segment_label_position: 'below',
        value_label_position: 'below',
        name_font_size: null,
        value_font_size: null,
        label_font_size: null,
        tap_action: { action: "more-info" },
        hold_action: { action: "none" },
        double_tap_action: { action: "none" }
      },
      config
    );

    // Provide a fallback if user had the old config
    if (config.segment_label_position && !config.value_label_position) {
        this._config.value_label_position = config.segment_label_position;
    }
    this._config = resolveCardConfig(config);

    // Needle label does NOT push it to additional rows now.
    // We only check if segment labels or value labels are visible.
    let hasLabels = false;
    if (this._config.show_segment_labels) hasLabels = true;
    if (this._config.show_value_labels) hasLabels = true;

    const hasHeader = this._config.show_name || this._config.show_value;

    // Strict 2 rows max, ignoring needle_label visibility for row scaling
    if (!hasHeader) {
      this._display_rows = 1; 
    } else {
      //this._display_rows = hasLabels ? 2 : 1;
      this._display_rows = 1; 
    }

    this._rendered = false;

    if (this._hass) {
      this._initialRender();
      this._updateState();
    }
  }

  set hass(hass) {
    const oldHass = this._hass;
    this._hass = hass;

    if (!this._rendered && this._config) {
      this._initialRender();
    }

    if (this._rendered && this._config) {
      const entityId = this._config.entity;
      if (!oldHass || oldHass.states[entityId] !== hass.states[entityId]) {
        this._updateState();
      }
    }
  }

  // Tell HA layout engine how many grid units to allocate
  getCardSize() {
    return this._config && this._config.orientation === 'vertical'
      ? 12
      : this._display_rows;
  }

  getGridOptions() {
    return this._config && this._config.orientation === 'vertical'
      ? { columns: 1, rows: 12 }
      : { columns: 12, rows: 1 };
    return this._config?.double_line ? 2 : 1;
  }

  getGridOptions() {
    const rows = this._config?.double_line ? 2 : 1;
    return {
      columns: 6,
      rows,
      min_rows: rows
    };
  }

  _getEntityState() {
    if (!this._hass || !this._config) return null;
    return this._hass.states[this._config.entity] || null;
  }

  _valueToNumber(val) {
    if (val === null || val === undefined) return NaN;
    const num = Number(val);
    return isNaN(num) ? NaN : num;
  }

  _valueToPercent(value, min, max) {
    if (isNaN(value) || isNaN(min) || isNaN(max) || max === min) return 0;
    const v = Math.min(Math.max(value, min), max);
    return ((v - min) / (max - min)) * 100;
  }

  _formatValue(value, decimals, trimZeros) {
    if (!Number.isFinite(value)) return '—';
    const formatted = value.toFixed(decimals);
    return trimZeros ? Number(formatted).toString() : formatted;
  }

  _buildGaugeBackground(segments, min, max) {
    if (!segments.length) return 'transparent';
    if (segments.length === 1) return segments[0].color;

    const configuredBlend = this._config.gradient_blend;
    const parsedBlend = configuredBlend === null || configuredBlend === undefined
      ? 50
      : Number(configuredBlend);
    const blend = Number.isFinite(parsedBlend)
      ? Math.min(100, Math.max(0, parsedBlend)) / 100
      : 0.5;
    const stops = [`${segments[0].color} 0%`];

    for (let i = 0; i < segments.length - 1; i++) {
      const left = segments[i];
      const right = segments[i + 1];
      const boundary = this._valueToPercent(left.to, min, max);
      const leftWidth = Math.max(0, left.to - left.from);
      const rightWidth = Math.max(0, right.to - right.from);
      const halfWidth = Math.min(leftWidth, rightWidth) * blend / 2;
      const start = this._valueToPercent(left.to - halfWidth, min, max);
      const end = this._valueToPercent(left.to + halfWidth, min, max);
      stops.push(`${left.color} ${blend === 0 ? boundary : start}%`);
      stops.push(`${right.color} ${blend === 0 ? boundary : end}%`);
    }

    stops.push(`${segments[segments.length - 1].color} 100%`);
    return `linear-gradient(90deg, ${stops.join(', ')})`;
  }

  _parseThickness(t) {
    if (!t) return null;
    if (typeof t === 'number') return t;
    if (typeof t === 'string') {
      const m = t.match(/([0-9]+(?:\.[0-9]+)?)/);
      if (m) return Number(m[1]);
    }
    return null;
  }

_resolveSegmentsAndMax(min, configMax) {
    const segmentsCfg = this._config.segments || [];

    if (!segmentsCfg.length) {
      return {
        max: configMax,
        segments: [{
          from: min,
          to: configMax,
          color: 'var(--primary-color)',
          back_color: '',
          label: '',
        }]
      };
    }

    const segments = [];
    let currentFrom = min;

    for (let i = 0; i < segmentsCfg.length; i++) {
      const seg = segmentsCfg[i];
      const endVal = this._valueToNumber(seg.value);

      segments.push({
        from: currentFrom,
        to: endVal,
        color: seg.color || 'var(--primary-color)',
        back_color: seg.back_color || '',
        label: seg.label || '',
      });
      currentFrom = endVal;
    }

    // MODIFICA QUI: Non sovrascrivere più configMax con l'ultimo segmento
    // Se l'ultimo segmento finisce prima del max configurato, 
    // il calcolo della percentuale userà comunque configMax.
    return { max: configMax, segments };
  }

  _handleAction(ev) {
    const action = ev.type === 'click' ? this._config.tap_action : this._config.hold_action;

    if (!action || action.action === 'none') return;

    const actionEvent = new Event('hass-action', {
      bubbles: true,
      composed: true,
    });

    actionEvent.detail = {
      config: {
        entity: this._config.entity,
        tap_action: this._config.tap_action,
        hold_action: this._config.hold_action,
        double_tap_action: this._config.double_tap_action
      },
      action: ev.type === 'click' ? 'tap' : 'hold'
    };

    this.dispatchEvent(actionEvent);
  }

  _initialRender() {
    if (!this._config) return;

    const isVertical = this._config.orientation === 'vertical';
    const entity = this._getEntityState();
    const min = this._valueToNumber(this._config.min);
    const configMax = this._valueToNumber(this._config.max);
    const { max, segments } = this._resolveSegmentsAndMax(min, configMax);

    this._cachedMin = min;
    this._cachedMax = max;
    this._cachedSegments = segments;

    const name = this._config.name || (entity && entity.attributes.friendly_name) || this._config.entity;

    const thicknessNum = this._parseThickness(this._config.gauge_thickness);
    const autoThickness = this._display_rows === 2 ? 18 : 12;
    const barThickness = thicknessNum || autoThickness;
    const barRadius = barThickness / 2;

    const iconleftcolor = this._config.icon_left_color ? `${this._config.icon_left_color}` : '#ffffff';
    const iconrightcolor = this._config.icon_right_color ? `${this._config.icon_right_color}` : '#ffffff';

    const nameSize = this._config.name_font_size ? `${this._config.name_font_size}px` : 'var(--tile-info-primary-font, 14px)'; 
    const valueSize = this._config.value_font_size ? `${this._config.value_font_size}px` : 'var(--tile-info-primary-font, 14px)'; 
    const labelSize = this._config.label_font_size ? `${this._config.label_font_size}px` : 'var(--ha-font-size-sm, 10px)';
    const hasTopGaugeLabels =
      (this._config.show_value_labels && this._config.value_label_position === 'above') ||
      (this._config.show_segment_labels && this._config.segment_label_position === 'above');
    const hasTopNeedleLabel = this._config.show_needle_label &&
      this._config.needle &&
      this._config.needle_label_position === 'above';
    const topLabelRows = (hasTopGaugeLabels ? 1 : 0) + (hasTopNeedleLabel ? 1 : 0);
    const headerBottomMargin = Math.max(
      this._display_rows === 2 ? 20 : 4,
      4 + topLabelRows * 14
    );

    // Enforce 2 rows max (56px or 120px)
    //const minHeight = this._display_rows === 1 ? '56px' : '120px';
    let minHeight = isVertical ? '672px' : '56px';
    if (!isVertical && this._config.double_line) {
        minHeight = '112px'; // Aumento leggero solo per far stare i numeri
    }

    const hasAction = [
      this._config.tap_action,
      this._config.hold_action,
      this._config.double_tap_action
    ].some(action => action && action.action && action.action !== 'none');

    const cardStyle = `
      :host {
        display: block;
        --mdc-icon-size: 24px;
        outline: none;
      }
      ha-card {
        box-sizing: border-box;
        padding: 0px 8px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        background-color: var(--ha-card-background, var(--card-background-color, white));
        border-radius: var(--ha-card-border-radius, 12px);
        box-shadow: var(--ha-card-box-shadow, none);
        border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
        transition: background-color 0.3s ease-out;
        cursor: ${hasAction ? 'pointer' : 'default'};
        height: 100%;
        min-height: ${minHeight};
      }
      ha-card:hover {
        background-color: var(--ha-card-hover-background, rgba(var(--rgb-primary-text-color), 0.04));
      }
      ha-card[role="button"]:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .card-content {
        display: flex;
        flex-direction: row;
        justify-content: center;
        àalign-items: flex-start;
        width: 100%;
        height: 100%;
        padding: 0 6px;
        box-sizing: border-box;
      }

      .icon-left { 
        align-items: center;
        color: ${iconleftcolor} !important;
      } 

      .icon-right { 
        align-items: center;
        color: ${iconrightcolor} !important;
      } 

      .icon-container {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        #margin-left: 6px;
        #margin-right: 6px;
        height: 40px;
        border-radius: 50%;
        background-color: var(--state-icon-active-color, rgba(68, 115, 158, 0.2));
        flex-shrink: 0;
      }
      .icon-container-no-circle {
        background-color: transparent;
        border-radius: 0;
      }
      .unavailable-badge {
        display: none;
        position: absolute;
        top: -2px;
        right: -2px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background-color: var(--warning-color, #ff9800);
        color: #fff;
        align-items: center;
        justify-content: center;
        line-height: 0;
        pointer-events: none;
      }
      .unavailable-badge ha-icon {
        --mdc-icon-size: 12px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        margin: 0;
        padding: 1px;
        line-height: 0;
      }
      ha-card.is-unavailable .unavailable-badge {
        display: flex;
      }

      .main {
        display: flex;
        flex-direction: column;
        justify-content: center;
        flex: 1;
        margin-left: 6px;
        margin-right: 6px;
        min-width: 0;
        height: 100%;
        margin-top: 0px;
      }

      .header {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        margin-bottom: ${headerBottomMargin}px;
        line-height: var(--ha-line-height-normal, 1.2);
        margin-top:-8px;
      }
      .name {
        font-size: ${nameSize};
        font-weight: var(--tile-info-primary-font-weight);
        line-height: var(--tile-info-primary-line-height);
        letter-spacing: var(--tile-info-primary-letter-spacing);
        color: var(--primary-text-color);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex: 1;
        min-width: 0;
      }
      .value {
        font-size: ${valueSize};
        font-weight: var(--tile-info-secondary-font-weight);
        line-height: var(--tile-info-secondary-line-height);
        letter-spacing: var(--tile-info-secondary-letter-spacing);
        color: var(--tile-info-secondary-color);
        white-space: nowrap;
        margin-left: ${this._config.show_name ? '8px' : 'auto'};
      }
      .gauge-wrapper {
        position: relative;
      }
      .gauge-container {
        position: relative;
        width: 100%;
        order: 2; /* Ensures it stays in middle between top/bottom labels */
      }
      .gauge-bar {
        position: relative;
        width: 100%;
        height: ${barThickness}px;
        border-radius: ${barRadius}px;
        overflow: hidden;
        background: rgba(127, 127, 127, 0.2);
        display: flex;
        flex-direction: row;
      }
      .segment {
        height: 100%;
        width: 100%;
        flex-shrink: 0;
      }
      .needle {
        position: absolute;
        top: -3px;
        bottom: -3px;
        width: ${this._config.needle_width || 3}px;
        border-radius: 2px;
        background: ${this._config.needle_color || '#ffffff'};
        transform: translateX(-50%);
        z-index: 2;
        pointer-events: none;
        transition: left 0.4s ease-out;
        ${this._config.needle_shadow !== false ? 'box-shadow: 2px 2px 3px rgba(0, 0, 0, 0.7);' : ''}
      }
      .needle-value {
        position: absolute;
        ${this._config.needle_label_position === 'above'
          ? `bottom: 100%; margin-bottom: ${hasTopGaugeLabels ? 15 : 1}px;`
          : 'top: 100%; margin-top: 2px;'}
        transform: translateX(-50%);
        font-size: ${labelSize};
        color: var(--secondary-text-color);
        white-space: nowrap;
        padding: 0 2px;
        z-index: 2;
        transition: left 0.4s ease-out;
      }

      /* Shared styles for both label containers */
      .labels-container-top, .labels-container-bottom {
        position: absolute;
        width: 100%;
        height: 14px;
      }

      .labels-container-top {
        order: 1;
        margin-top: -14px;
      }

      .labels-container-bottom {
        order: 3;
        margin-top: 2px;        
      }

      .label-item {
        position: absolute;
        transform: translateX(-50%);
        white-space: nowrap;
        font-size: ${labelSize};
        color: var(--secondary-text-color);
        line-height: 14px;
      }
      .label-item.edge-min {
        transform: translateX(0);
      }
      .label-item.edge-max {
        transform: translateX(-100%);
      }
      .unavailable {
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        font-size: var(--ha-font-size-sm, 12px);
        line-height: 1.2;
        color: var(--secondary-text-color);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        display: none;
      }
      ha-card.is-unavailable .gauge-visuals {
        visibility: hidden;
      }
      ha-card.is-unavailable .unavailable {
        display: block;
      }
      ha-card.is-unavailable .value,
      ha-card.is-unavailable .header.value-only {
        display: none;
      }
      ha-card.vertical .card-content {
        display: flex;
        flex: 1;
        flex-direction: column;
        align-items: stretch;
        min-height: 0;
        padding: 8px;
      }
      ha-card.vertical {
        max-width: 168px;
        margin-inline: auto;
      }
      ha-card.vertical .icon-container.icon-left {
        order: 3;
        align-self: center;
        margin: 4px 0;
      }
      ha-card.vertical .icon-container.icon-right {
        order: 1;
        align-self: center;
        margin: 4px 0;
      }
      ha-card.vertical .header {
        order: 0;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        margin: 0 0 4px;
        text-align: center;
      }
      ha-card.vertical .name,
      ha-card.vertical .value {
        width: 100%;
        margin: 0;
        text-align: center;
      }
      ha-card.vertical .main {
        order: 2;
        flex: 1;
        width: 100%;
        height: auto;
        min-height: 0;
        margin: 0;
        justify-content: flex-start;
      }
      .gauge-wrapper.vertical {
        display: flex;
        flex: 1;
        flex-direction: row;
        align-items: stretch;
        gap: 4px;
        width: 100%;
        height: 100%;
        min-height: 0;
      }
      .gauge-wrapper.vertical .labels-container-top,
      .gauge-wrapper.vertical .labels-container-bottom {
        position: relative;
        flex: 1 1 0;
        width: auto;
        height: auto;
        min-width: 0;
        margin: 0;
      }
      .gauge-wrapper.vertical .gauge-container {
        order: 2;
        flex: 0 0 ${barThickness}px;
        width: ${barThickness}px;
        height: auto;
      }
      .gauge-wrapper.vertical .gauge-bar {
        flex-direction: column-reverse;
        width: ${barThickness}px;
        height: 100%;
      }
      .gauge-wrapper.vertical .segment {
        flex: 1 1 0;
        width: 100%;
        height: auto;
      }
      .gauge-wrapper.vertical .labels-container-top {
        order: 1;
      }
      .gauge-wrapper.vertical .labels-container-bottom {
        order: 3;
      }
      .gauge-wrapper.vertical .label-item {
        top: auto;
        bottom: var(--label-position);
        width: calc(100% - 4px);
        overflow: hidden;
        text-overflow: ellipsis;
        transform: translateY(50%);
      }
      .gauge-wrapper.vertical .labels-container-top .label-item {
        left: auto;
        right: 4px;
        text-align: right;
      }
      .gauge-wrapper.vertical .labels-container-bottom .label-item {
        left: 4px;
        right: auto;
        text-align: left;
      }
      ha-card.vertical .needle {
        top: auto;
        right: -3px;
        bottom: 0;
        left: -3px;
        width: auto;
        height: ${this._config.needle_width || 3}px;
        transform: translateY(50%);
      }
      ha-card.vertical .needle-value {
        top: auto;
        right: auto;
        bottom: 0;
        left: 50%;
        transform: translate(-50%, 50%);
        background: var(--ha-card-background, var(--card-background-color, white));
        border-radius: 3px;
      }
    `;

    const iconleft = this._config.icon_left || (entity && entity.attributes && entity.attributes.icon);
    let iconLeftTemplate = '';
    const iconContainerClass = this._config.icon_background_circle
      ? 'icon-container'
      : 'icon-container icon-container-no-circle';

    if (this._config.show_icon_left) {
      if (iconleft) {
        iconLeftTemplate = `<div class="${iconContainerClass} icon-left"><ha-icon class="icon-left" icon="${iconleft}"></ha-icon><span class="unavailable-badge" aria-hidden="true"><ha-icon icon="mdi:help"></ha-icon></span></div>`;
      } else {
        iconLeftTemplate = `<div class="${iconContainerClass} icon-left"><ha-state-icon class="icon-left" id="state-icon"></ha-state-icon><span class="unavailable-badge" aria-hidden="true"><ha-icon icon="mdi:help"></ha-icon></span></div>`;
      }
    }

    const iconRight = this._config.icon_right || (entity && entity.attributes && entity.attributes.icon);
    let iconRightTemplate = '';

    if (this._config.show_icon_right) {
      if (iconRight) {
        iconRightTemplate = `<div class="${iconContainerClass} icon-right"><ha-icon class="icon-right" icon="${iconRight}"></ha-icon><span class="unavailable-badge" aria-hidden="true"><ha-icon icon="mdi:help"></ha-icon></span></div>`;
      } else {
        iconRightTemplate = `<div class="${iconContainerClass} icon-right"><ha-state-icon class="icon-right" id="state-icon-right"></ha-state-icon><span class="unavailable-badge" aria-hidden="true"><ha-icon icon="mdi:help"></ha-icon></span></div>`;
      }
    }

    let labelsTopHTML = '';
    let labelsBottomHTML = '';

    const showValues = this._config.show_value_labels;
    const showNames = this._config.show_segment_labels;
    const labelPositionStyle = percent => isVertical
      ? `--label-position: ${percent}%;`
      : `left: ${percent}%;`;
    const configuredSegmentDecimals = Number(this._config.segment_value_decimals);
    const segmentValueDecimals = Number.isInteger(configuredSegmentDecimals)
      ? Math.min(20, Math.max(0, configuredSegmentDecimals))
      : 0;

    if (showValues || showNames) {
      let topContent = '';
      let bottomContent = '';

      if (showValues) {
        let valStr = `<span class="label-item label-value edge-min" style="${labelPositionStyle(0)}">${min.toFixed(0)}</span>`;
        segments.forEach((seg, idx) => {
          if (idx < segments.length - 1) {
            const position = this._valueToPercent(seg.to, min, max);
            valStr += `<span class="label-item label-value" style="${labelPositionStyle(position)}">${seg.to.toFixed(0)}</span>`;
          }
        });
        valStr += `<span class="label-item label-value edge-max" style="${labelPositionStyle(100)}">${max.toFixed(0)}</span>`;
        let valStr = `<span class="label-item label-value edge-min" style="left: 0%;">${this._formatValue(min, segmentValueDecimals, this._config.segment_trim_zeros)}</span>`;
        segments.forEach((seg, idx) => {
          if (idx < segments.length - 1) {
            valStr += `<span class="label-item label-value" style="left: ${this._valueToPercent(seg.to, min, max)}%;">${this._formatValue(seg.to, segmentValueDecimals, this._config.segment_trim_zeros)}</span>`;
          }
        });
        valStr += `<span class="label-item label-value edge-max" style="left: 100%;">${this._formatValue(max, segmentValueDecimals, this._config.segment_trim_zeros)}</span>`;

        if (isVertical || this._config.value_label_position === 'above') topContent += valStr;
        else bottomContent += valStr;
      }

      if (showNames) {
        let nameStr = '';
        segments.forEach((seg) => {
          if (seg.label) {
            const midPct = this._valueToPercent((seg.from + seg.to) / 2, min, max);
            nameStr += `<span class="label-item label-name" style="${labelPositionStyle(midPct)}">${seg.label}</span>`;
          }
        });

        if (isVertical) bottomContent += nameStr;
        else if (this._config.segment_label_position === 'above') topContent += nameStr;
        else bottomContent += nameStr;
      }

      if (topContent || isVertical) labelsTopHTML = `<div class="labels-container-top">${topContent}</div>`;
      if (bottomContent || isVertical) labelsBottomHTML = `<div class="labels-container-bottom">${bottomContent}</div>`;
    } else if (isVertical) {
      labelsTopHTML = '<div class="labels-container-top"></div>';
      labelsBottomHTML = '<div class="labels-container-bottom"></div>';
    }

    let segmentElements = '';

    if (this._config.gradient) {
      // LOGICA GRADIENTE
      const gradientStops = segments.map((seg) => {
        const pctFrom = this._valueToPercent(seg.from, min, max);
        const pctTo = this._valueToPercent(seg.to, min, max);
        return `${seg.color} ${this._valueToPercent((seg.from + seg.to) / 2, min, max)}%`;
      }).join(', ');

      const gradientDirection = isVertical ? '0deg' : '90deg';
      segmentElements = `<div class="segment" style="width: 100%; background: linear-gradient(${gradientDirection}, ${gradientStops});"></div>`;
    if (this._config.smooth_gradients) {
      segmentElements = `<div class="segment" style="width: 100%; background: ${this._buildGaugeBackground(segments, min, max)};"></div>`;
    } else {
      const totalSpan = max - min || 1;
      segmentElements = segments.map((seg) => {
        const span = Math.max(0, Math.min(seg.to, max) - Math.min(seg.from, max));
        const flexValue = span / totalSpan;
        return `<div class="segment" style="flex: ${flexValue}; background: ${seg.color};"></div>`;
      }).join('');
    }

    const gaugeAndNeedleHTML = `
      <div class="gauge-container">
        <div class="gauge-bar">
          ${segmentElements}
        </div>
        ${this._config.needle ? `<div class="needle" id="needle" style="display: none;"></div>` : ''}
        ${this._config.show_needle_label && this._config.needle 
          ? `<div class="needle-value" id="needle-value" style="display: none;"></div>` 
          : ''}
      </div>
    `;

    const mainContent = `<div class="gauge-wrapper${isVertical ? ' vertical' : ''}">${labelsTopHTML}${gaugeAndNeedleHTML}${labelsBottomHTML}</div>`;
    const mainContent = `<div class="gauge-wrapper"><div class="gauge-visuals">${labelsTopHTML}${gaugeAndNeedleHTML}${labelsBottomHTML}</div><div class="unavailable" id="unavailable-text" role="status"></div></div>`;

    const showHeader = this._config.show_name || this._config.show_value;
    let headerHTML = '';
    if (showHeader) {
      headerHTML = `
        <div class="header${this._config.show_name ? '' : ' value-only'}">
          ${this._config.show_name ? `<div class="name">${name}${this._config.show_last_updated ? '<span id="last-updated-suffix" hidden> - <ha-relative-time id="last-updated"></ha-relative-time></span>' : ''}</div>` : ''}
          ${this._config.show_value ? `<div class="value" id="value-text"></div>` : ''}
        </div>
      `;
    }

    const content = `
      <style>${cardStyle}</style>
      <ha-card id="card" class="${isVertical ? 'vertical' : ''}" role="button" tabindex="0">
      <ha-card id="card"${hasAction ? ' role="button" tabindex="0"' : ''}>
        <div class="card-content">
          ${isVertical ? headerHTML : ''}
          ${iconLeftTemplate}
          <div class="main">
            ${isVertical ? '' : headerHTML}
            ${mainContent}
          </div>
		      ${iconRightTemplate}
        </div>
      </ha-card>
    `;

    this.shadowRoot.innerHTML = content;

    this._elements.value = this.shadowRoot.getElementById('value-text');
    this._elements.needle = this.shadowRoot.getElementById('needle');
    this._elements.needleValue = this.shadowRoot.getElementById('needle-value');
    this._elements.stateIcon = this.shadowRoot.getElementById('state-icon');
    this._elements.rightStateIcon = this.shadowRoot.getElementById('state-icon-right');
    this._elements.iconLeft = this.shadowRoot.querySelector('.icon-container.icon-left ha-icon, .icon-container.icon-left ha-state-icon');
    this._elements.iconRight = this.shadowRoot.querySelector('.icon-container.icon-right ha-icon, .icon-container.icon-right ha-state-icon');
    this._elements.relativeTime = this.shadowRoot.getElementById('last-updated');
    this._elements.lastUpdatedSuffix = this.shadowRoot.getElementById('last-updated-suffix');
    this._elements.unavailable = this.shadowRoot.getElementById('unavailable-text');
    this._elements.card = this.shadowRoot.getElementById('card');


    if (this._elements.card && hasAction) {
      this._elements.card.addEventListener('click', this._handleAction);

      let holdTimer;
      this._elements.card.addEventListener('mousedown', () => {
        holdTimer = setTimeout(() => {
          this._handleAction({ type: 'hold' });
        }, 500);
      });
      this._elements.card.addEventListener('mouseup', () => clearTimeout(holdTimer));
      this._elements.card.addEventListener('mouseleave', () => clearTimeout(holdTimer));

      this._elements.card.addEventListener('touchstart', () => {
        holdTimer = setTimeout(() => {
          this._handleAction({ type: 'hold' });
        }, 500);
      });
      this._elements.card.addEventListener('touchend', () => clearTimeout(holdTimer));
    }

    this._rendered = true;
  }

  _getActiveSegment(value) {
    if (!Number.isFinite(value)) return null;
    const segments = this._cachedSegments || [];
    return segments.find(segment => value <= segment.to) ||
      segments[segments.length - 1] ||
      null;
  }

  _updateBackgroundColor(value) {
    const card = this._elements.card;
    if (!card) return;

    const segment = this._getActiveSegment(value);
    card.style.removeProperty('background-color');
    if (segment && segment.back_color) {
      card.style.setProperty('background-color', segment.back_color);
    }
  }

  _updateIconColor(value) {
    if (!this._config.icon_color_from_segment) return;

    const segment = this._getActiveSegment(value);
    const color = segment && segment.color;
    for (const icon of [this._elements.iconLeft, this._elements.iconRight]) {
      if (!icon) continue;
      if (color) icon.style.setProperty('color', color, 'important');
      else icon.style.removeProperty('color');
    }
  }

  _updateLastUpdated(entity) {
    const relativeTime = this._elements.relativeTime;
    const suffix = this._elements.lastUpdatedSuffix;
    if (!relativeTime || !suffix) return;

    const timestamp = entity && entity.last_updated;
    const validTimestamp = Boolean(timestamp) && Number.isFinite(new Date(timestamp).getTime());
    suffix.hidden = !validTimestamp;
    relativeTime.hass = this._hass;
    if (validTimestamp) relativeTime.datetime = timestamp;
  }

  _updateState() {
    if (!this._rendered || !this._config || !this._hass) return;

    const entity = this._getEntityState();
    const rawValue = entity ? this._valueToNumber(entity.state) : NaN;
    const unavailable = !entity ||
      entity.state === 'unavailable' ||
      entity.state === 'unknown' ||
      !Number.isFinite(rawValue);

    if (this._elements.card) {
      this._elements.card.classList.toggle('is-unavailable', unavailable);
    }

    if (this._elements.stateIcon && entity) {
      this._elements.stateIcon.stateObj = entity;
      this._elements.stateIcon.hass = this._hass;
    }
    if (this._elements.rightStateIcon && entity) {
      this._elements.rightStateIcon.stateObj = entity;
      this._elements.rightStateIcon.hass = this._hass;
    }

    this._updateLastUpdated(entity);
    const segmentValue = unavailable ? NaN : rawValue;
    this._updateIconColor(segmentValue);
    this._updateBackgroundColor(segmentValue);

    if (unavailable) {
      if (this._elements.value) this._elements.value.style.display = 'none';
      if (this._elements.needle) this._elements.needle.style.display = 'none';
      if (this._elements.needleValue) this._elements.needleValue.style.display = 'none';
      if (this._elements.unavailable) {
        const state = entity && entity.state === 'unknown' ? 'unknown' : 'unavailable';
        const fallback = state === 'unknown' ? 'Unknown' : 'Unavailable';
        const label = typeof this._hass.localize === 'function'
          ? this._hass.localize(`state.default.${state}`)
          : null;
        this._elements.unavailable.textContent = label || fallback;
        this._elements.unavailable.title = label || fallback;
        this._elements.unavailable.style.display = 'block';
      }
      return;
    }

    if (this._elements.value) this._elements.value.style.display = 'block';
    if (this._elements.unavailable) {
      this._elements.unavailable.textContent = '';
      this._elements.unavailable.style.display = 'none';
    }

    const value = rawValue;

    // Check if user provided an override unit, otherwise use entity attribute, otherwise nothing
    const unit = (this._config.unit !== undefined && this._config.unit !== null)
      ? this._config.unit 
      : (entity && entity.attributes.unit_of_measurement) || '';

    const decimals = typeof this._config.decimals === 'number' ? this._config.decimals : 1;
    const valueText = this._formatValue(value, decimals, false);
    const displayString = `${valueText} ${unit}`.trim(); // Trim in case unit is empty so we don't have trailing space

    if (this._elements.value) {
      this._elements.value.textContent = displayString;
    }

    const showNeedle = this._config.needle && !isNaN(value);

    if (showNeedle) {
      const pct = this._valueToPercent(value, this._cachedMin, this._cachedMax);
      const pctClamped = Math.min(99, Math.max(1, pct));

      if (this._elements.needle) {
        this._elements.needle.style.display = 'block';
        if (this._config.orientation === 'vertical') {
          this._elements.needle.style.left = '';
          this._elements.needle.style.bottom = `${pctClamped}%`;
        } else {
          this._elements.needle.style.left = `${pctClamped}%`;
          this._elements.needle.style.bottom = '';
        }
      }

      if (this._elements.needleValue) {
        this._elements.needleValue.style.display = 'block';
        if (this._config.orientation === 'vertical') {
          this._elements.needleValue.style.left = '50%';
          this._elements.needleValue.style.bottom = `${pctClamped}%`;
        } else {
          this._elements.needleValue.style.left = `${pctClamped}%`;
          this._elements.needleValue.style.bottom = '';
        }
        this._elements.needleValue.textContent = displayString;
      }

      const needlepulse = this._config.needle_pulse && !isNaN(value);
      if (needlepulse) {
          // Usiamo filter invece di transform per non interferire con il 'left'
          this._elements.needle.animate([
            // { transform: 'scale(1)', transformOrigin: 'center', offset: 0 },
            // { transform: 'scale(1.2)', transformOrigin: 'center', offset: 0.08 },
            // { transform: 'scale(1)', transformOrigin: 'center', offset: 0.16 },
            // { transform: 'scale(1)', transformOrigin: 'center', offset: 1 }
              { boxShadow: '0 0 0 0 rgba(255, 255, 0, 1)', offset: 0 },
              { boxShadow: '0 0 0 15px rgba(255, 255, 0, 0)', offset: 0.7 },
              { boxShadow: '0 0 0 0 rgba(255, 255, 0, 0)', offset: 1 }
          ], {
              duration: this._config.needle_pulse_msec || 5000,
              iterations: Infinity,
              easing: 'ease-in-out'
          });
      }

    } else {
      if (this._elements.needle) this._elements.needle.style.display = 'none';
      if (this._elements.needleValue) this._elements.needleValue.style.display = 'none';
    }

    const cardpulse = this._config.card_pulse && !isNaN(value);
    //this._elements.card
    if (cardpulse) {
          this._elements.card.animate([
            { boxShadow: '0 0 0 0 rgba(255, 255, 0, 1)', offset: 0 },
            { boxShadow: '0 0 0 15px rgba(255, 255, 0, 0)', offset: 0.7 },
            { boxShadow: '0 0 0 0 rgba(255, 255, 0, 0)', offset: 1 }
          ], {
            duration: this._config.card_pulse_msec || 5000,
            iterations: Infinity,
            easing: 'ease-in-out'
          });
        }
  }
}

customElements.define('another-linear-gauge-card', AnotherLinearGaugeCard);

// -------------------------------------------------------------
// Editor Code Below
// -------------------------------------------------------------

const fireEvent = (node, type, detail, options) => {
  options = options || {};
  detail = detail === null || detail === undefined ? {} : detail;
  const event = new Event(type, {
    bubbles: options.bubbles === undefined ? true : options.bubbles,
    cancelable: Boolean(options.cancelable),
    composed: options.composed === undefined ? true : options.composed,
  });
  event.detail = detail;
  node.dispatchEvent(event);
  return event;
};


const SCHEMA = [
  {
    name: "entity",
    selector: { entity: {} }
  },
  {
    type: "grid",
    name: "",
    schema: [
      { name: "name", selector: { text: {} } },
      { name: "show_name", selector: { boolean: {} } },
      {
        name: "orientation",
        selector: {
          select: {
            options: [
              { value: "horizontal", label: "Horizontal" },
              { value: "vertical", label: "Vertical" }
            ]
          }
        }
      },
      { name: "min", selector: { number: { mode: "box", step: 1 } } },
      { name: "max", selector: { number: { mode: "box", step: 1 } } },
      { name: "double_line", selector: { boolean: {} } },
      { name: "show_value", selector: { boolean: {} } },
      { name: "card_pulse", selector: { boolean: {} } },
      { name: "card_pulse_msec", selector: { number: { mode: "box", min: 0, max: 30000, step: 100 } } },
    ]
  },
  {
    name: "unit",
    selector: { text: {} }
  },
  {
    title: "Icons",
    name: "",
    type: "expandable",
    schema: [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_icon_left", selector: { boolean: {} } },
          { name: "show_icon_right", selector: { boolean: {} } },
          { name: "icon_background_circle", selector: { boolean: {} } },
          { name: "icon_color_from_segment", selector: { boolean: {} } },
          { name: "show_last_updated", selector: { boolean: {} } },
          { name: "icon_left", selector: { icon: {} } },
          { name: "icon_right", selector: { icon: {} } },
          { name: "icon_left_color", selector: { text: {} } }, // Added color text input
          { name: "icon_right_color", selector: { text: {} } }, // Added color text input
        ]
      }
    ]
  },
  {
    title: "Appearance Overrides",
    name: "",
    type: "expandable",
    schema: [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "name_font_size", selector: { number: { mode: "box", min: 8, max: 40, step: 1 } } },
          { name: "value_font_size", selector: { number: { mode: "box", min: 8, max: 40, step: 1 } } },
          { name: "label_font_size", selector: { number: { mode: "box", min: 8, max: 40, step: 1 } } },
          { name: "gauge_thickness", selector: { number: { mode: "box", min: 2, max: 40, step: 1 } } }
        ]
      }
    ]
  },
  {
    title: "Needle Settings",
    name: "", 
    type: "expandable",
    schema: [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "needle", selector: { boolean: {} } },
          { name: "needle_width", selector: { number: { mode: "box", min: 1, max: 20, step: 1 } } },
          { name: "needle_pulse", selector: { boolean: {} } },
          { name: "needle_pulse_msec", selector: { number: { mode: "box", min: 0, max: 30000, step: 100 } } },
          { name: "needle_shadow", selector: { boolean: {} } },
          { name: "needle_color", selector: { text: {} } }, // Added color text input
          { name: "show_needle_label", selector: { boolean: {} } },
          { 
            name: "needle_label_position", 
            selector: { 
              select: { 
                options: [
                  {value: "above", label: "Above"}, 
                  {value: "below", label: "Below"}
                ] 
              } 
            } 
          },
        ]
      }
    ]
  },
  {
    title: "Labels Settings",
    name: "", 
    type: "expandable",
    schema: [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_segment_labels", selector: { boolean: {} } },
          { name: "show_value_labels", selector: { boolean: {} } },
          { name: "segment_value_decimals", selector: { number: { mode: "box", min: 0, max: 5, step: 1 } } },
          { name: "segment_trim_zeros", selector: { boolean: {} } },
          { 
            name: "segment_label_position", 
            selector: { 
              select: { 
                options: [
                  {value: "above", label: "Above"}, 
                  {value: "below", label: "Below"}
                ] 
              } 
            } 
          },
          { 
            name: "value_label_position", 
            selector: { 
              select: { 
                options: [
                  {value: "above", label: "Above"}, 
                  {value: "below", label: "Below"}
                ] 
              } 
            } 
          },
        ]
      }
    ]
  },
  {
    title: "Segments",
    name: "", 
    type: "expandable",
    schema: [
      { name: "smooth_gradients", selector: { boolean: {} } },
      { name: "gradient_blend", selector: { number: { mode: "slider", min: 0, max: 100, step: 5 } } },
      {
        name: "segments",
        selector: {
          object: {}
        }
      }
    ]
  },
  {
    title: "Actions",
    name: "", 
    type: "expandable",
    schema: [
      { name: "tap_action", selector: { ui_action: {} } },
      { name: "hold_action", selector: { ui_action: {} } },
      { name: "double_tap_action", selector: { ui_action: {} } },
    ]
  }
];

class AnotherLinearGaugeCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = {};
    this._formData = {};
    this._hass = null;
  }

  setConfig(config) {
    this._config = { orientation: "horizontal", ...config };
    this._config = { ...config };
    this._formData = resolveCardConfig(this._config);

    if (!this._form) {
      this._renderForm();
    } else {
      this._form.data = this._formData;
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) {
      this._form.hass = hass;
    }
  }

  _valueChanged(ev) {
    if (!this._config || !this._hass) {
      return;
    }
    const values = ev.detail.value;
    const previous = this._formData;
    const newConfig = { ...this._config };
    const formFields = new Set();
    const collectFields = schema => {
      for (const field of schema) {
        if (field.name) formFields.add(field.name);
        if (field.schema) collectFields(field.schema);
      }
    };
    collectFields(SCHEMA);
    let changed = false;

    for (const key of new Set([...Object.keys(previous), ...Object.keys(values)])) {
      if (!formFields.has(key)) continue;
      if (JSON.stringify(previous[key]) === JSON.stringify(values[key])) continue;
      changed = true;
      if (values[key] === undefined) delete newConfig[key];
      else newConfig[key] = values[key];
    }

    if (!changed) return;

    this._config = newConfig;
    this._formData = resolveCardConfig(newConfig);
    this._form.data = this._formData;

    fireEvent(this, "config-changed", { config: newConfig });
  }

  _renderForm() {
    if (!this.shadowRoot) return;

    this.shadowRoot.innerHTML = '';

    this._form = document.createElement("ha-form");
    this._form.hass = this._hass;
    this._form.data = this._formData;
    this._form.schema = SCHEMA;

    this._form.computeLabel = this._computeLabel;

    this._form.addEventListener("value-changed", this._valueChanged.bind(this));

    this.shadowRoot.appendChild(this._form);
  }

  _computeLabel(schema) {
    const customLabels = {
      entity: "Entity",
      double_line: "Double Line",
      orientation: "Gauge Orientation",
      name: "Name",
      card_pulse: "Pulse Card",
      card_pulse_msec: "Pulse mSec",
      icon_left: "Icon Left",
      icon_right: "Icon Right",
      icon_background_circle: "Icon Background Circle",
      icon_color_from_segment: "Icon Color From Segment",
      show_last_updated: "Show Entity Last Updated Time",
      min: "Minimum Value",
      max: "Maximum Value",
      smooth_gradients: "Smooth Gradients",
      gradient_blend: "Gradient Blend Width (%)",
      show_name: "Show Name",
      show_icon_left: "Show Left Icon",
      show_icon_right: "Show Right Icon",
      show_value: "Show Value",
      decimals: "Decimals",
      unit: "Unit Override",
      name_font_size: "Name Font Size (px)",
      value_font_size: "Value Font Size (px)",
      label_font_size: "Label Font Size (px)",
      gauge_thickness: "Gauge Bar Height (px)",
      needle: "Show Needle",
      needle_pulse: "Pulse Needle",
      needle_pulse_msec: "Pulse mSec",
      needle_width: "Needle Width (px)",
      needle_color: "Needle Color (HEX or Var)",
      icon_left_color: "Left Icon Color (HEX or Var)",
      icon_right_color: "Right Icon Color (HEX or Var)",
      show_needle_label: "Show Needle Label",
      needle_shadow: "Needle Shadow",
      needle_label_position: "Needle Label Position",
      show_segment_labels: "Show Segment Labels (Names)",
      show_value_labels: "Show Value Labels (Numbers)",
      segment_label_position: "Segment Name Position",
      value_label_position: "Value Number Position",
      segments: "Segments (YAML/JSON Array)",
      segment_value_decimals: "Segment Value Decimals",
      segment_trim_zeros: "Trim Unnecessary Zeros (Segments)",
      tap_action: "Tap Action",
      hold_action: "Hold Action",
      double_tap_action: "Double Tap Action"
    };

    if (customLabels[schema.name]) {
      return customLabels[schema.name];
    }
    return schema.name;
  }
}

customElements.define("another-linear-gauge-editor", AnotherLinearGaugeCardEditor);

window.customCards = window.customCards || [];
const cardIndex = window.customCards.findIndex(c => c.type === "another-linear-gauge-card");
if (cardIndex === -1) {
  window.customCards.push({
    type: 'another-linear-gauge-card',
    name: 'Another Linear Gauge Card',
    description: 'A linear gauge bar with needle indicator',
    preview: false,
  });
}

customElements.whenDefined('another-linear-gauge-card').then(() => {
    const cardConstructor = customElements.get('another-linear-gauge-card');

    cardConstructor.getConfigElement = function() {
        return document.createElement("another-linear-gauge-editor");
    };

    cardConstructor.getStubConfig = function() {
        return {
            entity: "",
            min: 0,
            max: 100,
            orientation: "horizontal",
            needle: true,
            show_segment_labels: false,
            segment_label_position: 'below',
            value_label_position: 'above',
            segments: [
                { value: 33, color: "var(--info-color)", label: "Low" },
                { value: 66, color: "var(--warning-color)", label: "Med" },
                { value: 100, color: "var(--error-color)", label: "High" }
            ]
        };
    };
});