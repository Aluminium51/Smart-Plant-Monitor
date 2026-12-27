#pragma once

#include <pgmspace.h>

// 100% offline single-page Smart Plant Web Dashboard stored in Flash (PROGMEM).
// Zero external CDN links, fonts, or third-party scripts.
const char INDEX_HTML[] PROGMEM = R"PLANT_UI(<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<title>Smart Plant</title>
<script>
(function () {
  try {
    var saved = localStorage.getItem('plant-ui-theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
</script>
<style>
:root {
  --shell-bg: #16382c;
  --shell-border: #0f2920;
  --shell-text: #f4f7f4;
  --shell-muted: #b6cfc3;
  --shell-well: rgba(255, 255, 255, 0.1);
  --shell-well-border: rgba(255, 255, 255, 0.14);
  --shell-tab-active-bg: #fafbf9;
  --shell-tab-active-text: #132f25;
  --shell-btn-hover: rgba(255, 255, 255, 0.16);

  --bg: #eff2ec;
  --surface: #fafbf9;
  --surface-2: #e7ede5;
  --surface-hover: #dde6db;
  --border: #cfd8ce;
  --border-strong: #aab8a9;

  --text: #14211b;
  --text-muted: #495b52;

  --primary: #16382c;
  --primary-hover: #1f4e3d;
  --primary-active: #102a21;
  --primary-text: #fafbf9;

  --v12: #146645;
  --v12-soft: #e0f2e9;
  --v12-border: #9fd3ba;
  --v20: #0c5b87;
  --v20-soft: #e0f0f8;
  --v20-border: #9ecae3;
  --lux: #945404;
  --lux-soft: #fbf0dc;
  --lux-border: #e5c68f;

  --danger: #ad2721;
  --danger-soft: #fceceb;
  --danger-border: #ebb3b0;
  --danger-track: rgba(173, 39, 33, 0.12);

  --ok: #146645;
  --ok-soft: #e0f2e9;
  --ok-border: #9fd3ba;

  --drift-span: rgba(20, 33, 27, 0.11);
  --focus: #146645;
  --selection-bg: #c9e6d8;
  --selection-text: #10241b;

  --zone-dark: #d7dfe4;
  --zone-shade: #dce6e0;
  --zone-indirect: #efe8cf;
  --zone-bright: #f5d89f;

  --radius-panel: 12px;
  --radius-ctrl: 8px;
  --radius-pill: 999px;

  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

[data-theme="dark"] {
  --shell-bg: #0e231b;
  --shell-border: #20392f;
  --shell-text: #edf4ef;
  --shell-muted: #98b4a6;
  --shell-well: rgba(255, 255, 255, 0.07);
  --shell-well-border: rgba(255, 255, 255, 0.12);
  --shell-tab-active-bg: #245140;
  --shell-tab-active-text: #f2f8f4;
  --shell-btn-hover: rgba(255, 255, 255, 0.12);

  --bg: #0d1210;
  --surface: #141c19;
  --surface-2: #1c2723;
  --surface-hover: #24332d;
  --border: #26352f;
  --border-strong: #3b5148;

  --text: #ecf2ee;
  --text-muted: #99b0a4;

  --primary: #37b881;
  --primary-hover: #45ca91;
  --primary-active: #2c9f6e;
  --primary-text: #081c13;

  --v12: #42ca8d;
  --v12-soft: rgba(66, 202, 141, 0.14);
  --v12-border: rgba(66, 202, 141, 0.34);
  --v20: #5bb4ec;
  --v20-soft: rgba(91, 180, 236, 0.14);
  --v20-border: rgba(91, 180, 236, 0.34);
  --lux: #e8ae42;
  --lux-soft: rgba(232, 174, 66, 0.14);
  --lux-border: rgba(232, 174, 66, 0.34);

  --danger: #f27068;
  --danger-soft: rgba(242, 112, 104, 0.14);
  --danger-border: rgba(242, 112, 104, 0.36);
  --danger-track: rgba(242, 112, 104, 0.18);

  --ok: #42ca8d;
  --ok-soft: rgba(66, 202, 141, 0.14);
  --ok-border: rgba(66, 202, 141, 0.34);

  --drift-span: rgba(236, 242, 238, 0.16);
  --focus: #42ca8d;
  --selection-bg: #23533f;
  --selection-text: #f0f8f3;

  --zone-dark: #1d282e;
  --zone-shade: #1e2d27;
  --zone-indirect: #322f20;
  --zone-bright: #463519;
}

*, *::before, *::after { box-sizing: border-box; }

::selection {
  background: var(--selection-bg);
  color: var(--selection-text);
}

html {
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  scrollbar-color: var(--border-strong) transparent;
}

a { text-underline-offset: 3px; }

body {
  margin: 0;
  min-height: 100vh;
  background: var(--bg);
  color: var(--text);
  caret-color: var(--focus);
}

button, input {
  font: inherit;
  color: inherit;
}

:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}

.tnum { font-variant-numeric: tabular-nums; }
.mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* ---- Committed Deep-Pine Top Shell ---- */
.shell {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--shell-bg);
  color: var(--shell-text);
  border-bottom: 1px solid var(--shell-border);
}

.shell-inner {
  max-width: 1080px;
  margin: 0 auto;
  padding: 10px 16px;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px 16px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.brand-mark {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.11);
  border: 1px solid rgba(255, 255, 255, 0.16);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: var(--shell-text);
}

.brand-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  line-height: 1.2;
  white-space: nowrap;
}

.nav-tabs {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 9px;
  background: var(--shell-well);
  border: 1px solid var(--shell-well-border);
}

.nav-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 13px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--shell-muted);
  font-size: 0.875rem;
  font-weight: 560;
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}

.nav-tab:hover {
  color: var(--shell-text);
  background: var(--shell-btn-hover);
}

.nav-tab[aria-selected="true"] {
  background: var(--shell-tab-active-bg);
  color: var(--shell-tab-active-text);
  font-weight: 640;
}

.nav-tab:focus-visible {
  outline-color: #fafbf9;
}

.shell-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.device-meta {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-size: 0.8125rem;
  color: var(--shell-muted);
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.link-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--shell-well);
  border: 1px solid var(--shell-well-border);
  font-size: 0.8125rem;
  font-weight: 560;
  color: var(--shell-text);
  white-space: nowrap;
}

.link-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #9db7ab;
  flex-shrink: 0;
}

.link-badge[data-state="live"] .link-dot { background: #5ee0a2; }
.link-badge[data-state="paused"] .link-dot { background: #f0bc58; }
.link-badge[data-state="err"] .link-dot { background: #f7827b; }

.icon-btn {
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--shell-well-border);
  background: var(--shell-well);
  color: var(--shell-text);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 160ms ease;
}

.icon-btn:hover { background: var(--shell-btn-hover); }
.icon-btn:focus-visible { outline-color: #fafbf9; }

/* ---- Main Layout ---- */
.main {
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px 16px 40px;
}

.view-panel[hidden] { display: none; }

.stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.cal-stack {
  max-width: 820px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---- Contextual Alerts (Full border + soft tint, no one-sided bar) ---- */
.alert-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.alert-stack:empty {
  display: none;
  margin-bottom: 0;
}

.alert-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 14px;
  border-radius: var(--radius-panel);
  border: 1px solid var(--danger-border);
  background: var(--danger-soft);
  color: var(--text);
  font-size: 0.875rem;
  line-height: 1.4;
}

.alert-item.warn {
  border-color: var(--lux-border);
  background: var(--lux-soft);
}

.alert-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.alert-icon {
  color: var(--danger);
  flex-shrink: 0;
  margin-top: 1px;
}

.alert-item.warn .alert-icon { color: var(--lux); }

.alert-action {
  flex-shrink: 0;
  min-height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 150ms ease;
}

.alert-action:hover { background: var(--surface-2); }

/* ---- Architectural Surface Panel (Single elevation: 1px border, zero shadows) ---- */
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-panel);
  overflow: hidden;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
}

.panel-title-wrap {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px 10px;
}

.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  color: var(--text);
}

.panel-meta {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text-muted);
  font-size: 0.78125rem;
  font-weight: 600;
  white-space: nowrap;
}

.status-chip.ok {
  background: var(--ok-soft);
  border-color: var(--ok-border);
  color: var(--ok);
}

.status-chip.danger {
  background: var(--danger-soft);
  border-color: var(--danger-border);
  color: var(--danger);
}

.status-chip.lux {
  background: var(--lux-soft);
  border-color: var(--lux-border);
  color: var(--lux);
}

/* ---- Signature Move 1: Unified Dual-Probe Moisture Track ---- */
.track-stage {
  padding: 18px 18px 16px;
}

.marker-lane {
  position: relative;
  height: 32px;
}

.probe-pin {
  position: absolute;
  left: 0%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 0.78125rem;
  font-weight: 650;
  line-height: 1.2;
  white-space: nowrap;
  border: 1px solid transparent;
  transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease;
}

.probe-pin.align-left { transform: translateX(0); }
.probe-pin.align-right { transform: translateX(-100%); }

.probe-pin.v12 {
  bottom: 6px;
  background: var(--v12-soft);
  border-color: var(--v12-border);
  color: var(--v12);
}

.probe-pin.v20 {
  top: 6px;
  background: var(--v20-soft);
  border-color: var(--v20-border);
  color: var(--v20);
}

.track-rail {
  position: relative;
  height: 26px;
  border-radius: 7px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  overflow: visible;
}

.track-alert-zone {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 30%;
  background: var(--danger-track);
  border-radius: 6px 0 0 6px;
  transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.track-ticks {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.track-tick {
  position: absolute;
  top: 5px;
  bottom: 5px;
  width: 1px;
  background: var(--border-strong);
  opacity: 0.65;
}

.track-drift-span {
  position: absolute;
  top: 6px;
  bottom: 6px;
  left: 0%;
  width: 0%;
  border-radius: 4px;
  background: var(--drift-span);
  transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.track-threshold {
  position: absolute;
  top: -4px;
  bottom: -4px;
  left: 30%;
  width: 2px;
  transform: translateX(-50%);
  background: var(--danger);
  border-radius: 2px;
  z-index: 2;
  transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.track-needle {
  position: absolute;
  width: 3px;
  transform: translateX(-50%);
  border-radius: 2px;
  z-index: 3;
  transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.track-needle.v12 {
  top: -6px;
  bottom: 10px;
  background: var(--v12);
}

.track-needle.v20 {
  top: 10px;
  bottom: -6px;
  background: var(--v20);
}

.track-scale {
  margin-top: 8px;
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: var(--text-muted);
}

/* ---- Comparative Probe Readout Strip (Hairline subdivided, not nested cards) ---- */
.probe-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 0.85fr;
  border-top: 1px solid var(--border);
}

.probe-cell {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.probe-cell + .probe-cell {
  border-left: 1px solid var(--border);
}

.probe-cell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.probe-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 0.875rem;
  font-weight: 620;
  color: var(--text);
}

.series-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

.series-dot.v12 { background: var(--v12); }
.series-dot.v20 { background: var(--v20); }
.series-dot.lux { background: var(--lux); }

.pin-tag {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.probe-val-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.probe-val {
  font-size: 2.125rem;
  font-weight: 680;
  line-height: 1.05;
  letter-spacing: -0.03em;
  color: var(--text);
}

.probe-val.is-dry { color: var(--danger); }

.probe-unit {
  font-size: 1rem;
  font-weight: 560;
  color: var(--text-muted);
}

.probe-specs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.probe-specs strong {
  color: var(--text);
  font-weight: 600;
}

.drift-cell {
  background: var(--surface-2);
}

.drift-val {
  font-size: 1.5rem;
  font-weight: 660;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--text);
}

/* ---- Signature Move 2: Ambient Light & Calibrated Daylight Spectrum ---- */
.light-body {
  padding: 16px 18px 18px;
  display: grid;
  grid-template-columns: minmax(195px, 260px) 1fr;
  align-items: center;
  gap: 16px 24px;
}

.light-reading {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.light-val-row {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
}

.light-val {
  font-size: 2rem;
  font-weight: 680;
  line-height: 1.05;
  letter-spacing: -0.03em;
  color: var(--text);
}

.light-val.is-offline {
  font-size: 1.375rem;
  color: var(--danger);
}

.light-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.spectrum-wrap {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.spectrum-bar {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 2px;
  height: 22px;
  padding: 2px;
  border-radius: 7px;
  background: var(--border);
}

.spectrum-seg {
  height: 100%;
  opacity: 0.65;
  transition: opacity 180ms ease;
}

.spectrum-seg:first-child { border-radius: 5px 0 0 5px; background: var(--zone-dark); }
.spectrum-seg:nth-child(2) { background: var(--zone-shade); }
.spectrum-seg:nth-child(3) { background: var(--zone-indirect); }
.spectrum-seg:nth-child(4) { border-radius: 0 5px 5px 0; background: var(--zone-bright); }

.spectrum-seg.active { opacity: 1; }

.spectrum-wrap.is-offline .spectrum-seg { opacity: 0.28; }

.spectrum-pointer {
  position: absolute;
  top: -5px;
  bottom: -5px;
  left: 0%;
  width: 4px;
  transform: translateX(-50%);
  border-radius: 3px;
  background: var(--lux);
  border: 1px solid var(--surface);
  transition: left 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease;
}

.spectrum-wrap.is-offline .spectrum-pointer { opacity: 0; }

.spectrum-labels {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.spectrum-lbl {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.spectrum-lbl strong {
  color: var(--text);
  font-weight: 600;
}

.spectrum-lbl[data-active="true"] strong {
  color: var(--lux);
}

/* ---- Live History Chart ---- */
.chart-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.ctrl-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 11px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 0.8125rem;
  font-weight: 560;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}

.ctrl-btn:hover { background: var(--surface-2); }
.ctrl-btn:active { background: var(--surface-hover); }
.ctrl-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.ctrl-btn[aria-pressed="true"] {
  background: var(--lux-soft);
  border-color: var(--lux-border);
  color: var(--lux);
}

.chart-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 10px 18px 0;
  font-size: 0.78125rem;
  color: var(--text-muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend-dash {
  width: 14px;
  height: 0;
  border-top: 2px dashed var(--danger);
}

.chart-stage {
  position: relative;
  height: 256px;
  padding: 8px 14px 14px;
  touch-action: pan-y;
}

#historyChart {
  display: block;
  width: 100%;
  height: 100%;
}

.chart-tooltip {
  position: absolute;
  top: 12px;
  left: 16px;
  pointer-events: none;
  opacity: 0;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 0.78125rem;
  line-height: 1.45;
  min-width: 168px;
  transition: opacity 120ms ease;
  z-index: 5;
}

.chart-tooltip.visible { opacity: 1; }

.tt-time {
  font-weight: 650;
  color: var(--text-muted);
  margin-bottom: 4px;
}

.tt-row {
  display: flex;
  justify-content: space-between;
  gap: 14px;
}

.tt-row .k {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
}

/* ---- Calibrate Workspace ---- */
.bench-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
}

.bench-cell {
  padding: 14px 18px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.bench-cell + .bench-cell {
  border-left: 1px solid var(--border);
}

.bench-raw {
  font-size: 1.5rem;
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--text);
}

.cal-probes {
  display: grid;
  grid-template-columns: 1fr 1fr;
}

.cal-col {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cal-col + .cal-col {
  border-left: 1px solid var(--border);
}

.cal-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.capture-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.capture-btn {
  min-height: 40px;
  padding: 6px 10px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--border-strong);
  background: var(--surface-2);
  color: var(--text);
  font-size: 0.8125rem;
  font-weight: 620;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}

.capture-btn:hover { background: var(--surface-hover); }
.capture-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.field-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field label {
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--text-muted);
}

.num-input {
  width: 100%;
  min-height: 40px;
  padding: 8px 10px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 0.9375rem;
  transition: border-color 150ms ease;
}

.num-input:hover { border-color: var(--text-muted); }
.num-input:focus { border-color: var(--focus); }

.span-note {
  font-size: 0.78125rem;
  color: var(--text-muted);
}

.threshold-band {
  padding: 18px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.threshold-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.threshold-ctrl {
  display: grid;
  grid-template-columns: 1fr 84px;
  align-items: center;
  gap: 12px;
}

.range-input {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--border);
  accent-color: var(--primary);
  cursor: pointer;
}

.range-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--primary);
  border: 2px solid var(--surface);
  cursor: pointer;
}

.range-input::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--primary);
  border: 2px solid var(--surface);
  cursor: pointer;
}

.cal-footer {
  padding: 14px 18px;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
}

.cal-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-primary {
  min-height: 40px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--radius-ctrl);
  background: var(--primary);
  color: var(--primary-text);
  font-size: 0.875rem;
  font-weight: 640;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.btn-primary:hover { background: var(--primary-hover); }
.btn-primary:active { background: var(--primary-active); }
.btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }

.btn-secondary {
  min-height: 40px;
  padding: 0 14px;
  border-radius: var(--radius-ctrl);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 0.875rem;
  font-weight: 580;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}

.btn-secondary:hover { background: var(--surface-hover); }
.btn-secondary.armed {
  border-color: var(--danger);
  color: var(--danger);
  background: var(--danger-soft);
}
.btn-secondary:disabled { opacity: 0.55; cursor: not-allowed; }

.cal-feedback {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--text-muted);
  min-height: 1.25em;
}

.cal-feedback.ok { color: var(--ok); font-weight: 600; }
.cal-feedback.err { color: var(--danger); font-weight: 600; }

/* ---- Footer ---- */
.site-footer {
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 16px 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 16px;
  font-size: 0.78125rem;
  color: var(--text-muted);
}

/* ---- Responsive Breakpoints ---- */
@media (max-width: 780px) {
  .shell-inner {
    grid-template-columns: 1fr auto;
    gap: 10px;
  }

  .nav-tabs {
    grid-column: 1 / -1;
    order: 3;
    justify-self: stretch;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .nav-tab { min-height: 38px; }

  .device-meta { display: none; }

  .probe-grid {
    grid-template-columns: 1fr 1fr;
  }

  .drift-cell {
    grid-column: 1 / -1;
    border-left: 0 !important;
    border-top: 1px solid var(--border);
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    padding: 12px 18px;
  }

  .light-body {
    grid-template-columns: 1fr;
    gap: 14px;
  }

  .bench-grid,
  .cal-probes {
    grid-template-columns: 1fr;
  }

  .bench-cell + .bench-cell,
  .cal-col + .cal-col {
    border-left: 0;
    border-top: 1px solid var(--border);
  }

  .chart-stage { height: 224px; }
}

@media (max-width: 460px) {
  .main { padding: 14px 12px 32px; }
  .panel-head { padding: 12px 14px; }
  .track-stage { padding: 14px 14px 12px; }
  .probe-cell { padding: 14px; }
  .probe-val { font-size: 1.875rem; }
  .light-body { padding: 14px; }
  .light-val { font-size: 1.75rem; }
  .cal-col, .threshold-band { padding: 14px; }
  .cal-footer { padding: 12px 14px; }
  .spectrum-labels { font-size: 0.6875rem; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
</style>
</head>
<body>

<header class="shell">
  <div class="shell-inner">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 21V9"/>
          <path d="M12 13C7.5 13 4.5 9.8 4.5 5.5c4.3 0 7.5 2.7 7.5 7.5Z"/>
          <path d="M12 10c0-4.2 3-7 7.5-7 0 4.3-2.9 7-7.5 7Z"/>
        </svg>
      </div>
      <h1 class="brand-title">Smart Plant</h1>
    </div>

    <nav class="nav-tabs" role="tablist" aria-label="Dashboard views">
      <button id="tabBtnMonitor" class="nav-tab" type="button" role="tab" aria-selected="true" aria-controls="panelMonitor">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 12h4l3-7 4 14 3-7h4"/>
        </svg>
        Monitor
      </button>
      <button id="tabBtnCalibrate" class="nav-tab" type="button" role="tab" aria-selected="false" aria-controls="panelCalibrate" tabindex="-1">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/>
          <path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>
        </svg>
        Calibrate
      </button>
    </nav>

    <div class="shell-right">
      <div class="device-meta" aria-label="Device status">
        <span class="meta-item mono" id="rssiMeta" title="Wi-Fi signal strength">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12.55a11 11 0 0 1 14.08 0"/>
            <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
            <path d="M12 20h.01"/>
          </svg>
          <span id="rssiText">-- dBm</span>
        </span>
        <span class="meta-item mono" id="uptimeMeta" title="ESP32 uptime">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 7v5l3 2"/>
          </svg>
          <span id="uptimeText">--:--</span>
        </span>
      </div>

      <span class="link-badge" id="connBadge" data-state="init" aria-live="polite">
        <span class="link-dot" aria-hidden="true"></span>
        <span id="connLabel">Connecting</span>
      </span>

      <button class="icon-btn" id="themeBtn" type="button" aria-label="Switch color theme" title="Switch color theme">
        <svg id="themeIcon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>
        </svg>
      </button>
    </div>
  </div>
</header>

<main class="main">
  <div id="alertStack" class="alert-stack" role="region" aria-label="Active alerts" aria-live="polite"></div>

  <!-- ======== MONITOR TAB ======== -->
  <section id="panelMonitor" class="view-panel" role="tabpanel" aria-labelledby="tabBtnMonitor">
    <div class="stack">

      <!-- 1. Unified Dual-Probe Soil Moisture Instrument -->
      <section class="panel" aria-labelledby="moistureHeading">
        <div class="panel-head">
          <div class="panel-title-wrap">
            <h2 class="panel-title" id="moistureHeading">Soil moisture</h2>
            <span class="panel-meta tnum" id="thresholdMeta">Alert below 30%</span>
          </div>
          <span class="status-chip" id="moistureStateChip">Waiting</span>
        </div>

        <div class="track-stage" aria-label="Unified dual-probe moisture scale">
          <div class="marker-lane">
            <div class="probe-pin v12 tnum align-left" id="pinV12">v1.2 · --%</div>
          </div>

          <div class="track-rail">
            <div class="track-alert-zone" id="trackAlertZone"></div>
            <div class="track-ticks" aria-hidden="true">
              <span class="track-tick" style="left:25%"></span>
              <span class="track-tick" style="left:50%"></span>
              <span class="track-tick" style="left:75%"></span>
            </div>
            <div class="track-drift-span" id="trackDriftSpan"></div>
            <div class="track-threshold" id="trackThreshold" title="Low-moisture alert threshold"></div>
            <div class="track-needle v12" id="needleV12"></div>
            <div class="track-needle v20" id="needleV20"></div>
          </div>

          <div class="marker-lane">
            <div class="probe-pin v20 tnum align-left" id="pinV20">v2.0 · --%</div>
          </div>

          <div class="track-scale tnum" aria-hidden="true">
            <span>0% Dry</span>
            <span>25%</span>
            <span>50%</span>
            <span>75%</span>
            <span>100% Wet</span>
          </div>
        </div>

        <div class="probe-grid">
          <div class="probe-cell">
            <div class="probe-cell-head">
              <span class="probe-label"><span class="series-dot v12" aria-hidden="true"></span>Probe v1.2</span>
              <span class="pin-tag mono">GPIO 34</span>
            </div>
            <div class="probe-val-row">
              <span class="probe-val tnum" id="v12Pct">--</span>
              <span class="probe-unit">%</span>
            </div>
            <div class="probe-specs mono">
              <span>Raw <strong id="v12Raw">----</strong></span>
              <span>Cal <strong id="v12Cal">----</strong></span>
            </div>
          </div>

          <div class="probe-cell">
            <div class="probe-cell-head">
              <span class="probe-label"><span class="series-dot v20" aria-hidden="true"></span>Probe v2.0</span>
              <span class="pin-tag mono">GPIO 35</span>
            </div>
            <div class="probe-val-row">
              <span class="probe-val tnum" id="v20Pct">--</span>
              <span class="probe-unit">%</span>
            </div>
            <div class="probe-specs mono">
              <span>Raw <strong id="v20Raw">----</strong></span>
              <span>Cal <strong id="v20Cal">----</strong></span>
            </div>
          </div>

          <div class="probe-cell drift-cell">
            <div class="probe-cell-head">
              <span class="probe-label">Probe drift</span>
              <span class="pin-tag" id="driftDir">--</span>
            </div>
            <div class="drift-val tnum" id="driftPct">--%</div>
            <div class="probe-specs mono">
              <span>Δ Raw <strong id="driftRaw">--</strong></span>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. Ambient Light & Calibrated Daylight Spectrum -->
      <section class="panel" aria-labelledby="lightHeading">
        <div class="panel-head">
          <div class="panel-title-wrap">
            <h2 class="panel-title" id="lightHeading">Ambient light</h2>
            <span class="panel-meta mono">BH1750FVI · I2C 0x23</span>
          </div>
          <span class="status-chip" id="luxBadge">Waiting</span>
        </div>

        <div class="light-body">
          <div class="light-reading">
            <div class="light-val-row">
              <span class="light-val tnum" id="luxVal">--</span>
              <span class="probe-unit" id="luxUnit">lx</span>
            </div>
            <span class="light-sub" id="luxHint">Reading I2C sensor</span>
          </div>

          <div class="spectrum-wrap" id="spectrumWrap" aria-label="Logarithmic daylight spectrum">
            <div class="spectrum-bar">
              <div class="spectrum-seg" id="segDark"></div>
              <div class="spectrum-seg" id="segShade"></div>
              <div class="spectrum-seg" id="segIndirect"></div>
              <div class="spectrum-seg" id="segBright"></div>
              <div class="spectrum-pointer" id="luxPointer"></div>
            </div>
            <div class="spectrum-labels">
              <div class="spectrum-lbl" id="lblDark"><strong>Dark</strong><span class="tnum">&lt;50 lx</span></div>
              <div class="spectrum-lbl" id="lblShade"><strong>Shade</strong><span class="tnum">50–500</span></div>
              <div class="spectrum-lbl" id="lblIndirect"><strong>Indirect</strong><span class="tnum">500–5k</span></div>
              <div class="spectrum-lbl" id="lblBright"><strong>Bright Sun</strong><span class="tnum">5k+ lx</span></div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Rolling Telemetry Chart -->
      <section class="panel" aria-labelledby="chartHeading">
        <div class="panel-head">
          <div class="panel-title-wrap">
            <h2 class="panel-title" id="chartHeading">Live history</h2>
            <span class="panel-meta tnum" id="chartCount">0 / 60 pts · 2s</span>
          </div>
          <div class="chart-controls">
            <button class="ctrl-btn" id="luxToggleBtn" type="button" aria-pressed="false">
              <span class="series-dot lux" aria-hidden="true"></span>
              Lux curve
            </button>
            <button class="ctrl-btn" id="pauseBtn" type="button" aria-pressed="false">
              <svg id="pauseIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
              </svg>
              <span id="pauseText">Pause</span>
            </button>
            <button class="ctrl-btn" id="clearBtn" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>
              </svg>
              Clear
            </button>
          </div>
        </div>

        <div class="chart-legend">
          <span class="legend-item"><span class="series-dot v12" aria-hidden="true"></span>Probe v1.2 (%)</span>
          <span class="legend-item"><span class="series-dot v20" aria-hidden="true"></span>Probe v2.0 (%)</span>
          <span class="legend-item"><span class="legend-dash" aria-hidden="true"></span><span id="legendAlert">Alert (30%)</span></span>
          <span class="legend-item" id="legendLux" hidden><span class="series-dot lux" aria-hidden="true"></span>Light (lx)</span>
        </div>

        <div class="chart-stage" id="chartStage">
          <canvas id="historyChart" role="img" aria-label="Rolling moisture and light telemetry chart"></canvas>
          <div class="chart-tooltip tnum" id="chartTooltip" aria-hidden="true"></div>
        </div>
      </section>

    </div>
  </section>

  <!-- ======== CALIBRATE TAB ======== -->
  <section id="panelCalibrate" class="view-panel" role="tabpanel" aria-labelledby="tabBtnCalibrate" hidden>
    <div class="cal-stack">

      <!-- Live Raw ADC Bench Strip -->
      <section class="panel" aria-labelledby="benchHeading">
        <div class="panel-head">
          <div class="panel-title-wrap">
            <h2 class="panel-title" id="benchHeading">Live raw ADC</h2>
            <span class="panel-meta">Watch values stabilize before capturing Dry or Wet</span>
          </div>
          <span class="status-chip" id="benchPollChip">2s refresh</span>
        </div>
        <div class="bench-grid">
          <div class="bench-cell">
            <div>
              <div class="probe-label"><span class="series-dot v12" aria-hidden="true"></span>Probe v1.2</div>
              <div class="pin-tag mono">GPIO 34 · <span id="benchV12Pct">--%</span></div>
            </div>
            <div class="bench-raw mono" id="benchV12Raw">----</div>
          </div>
          <div class="bench-cell">
            <div>
              <div class="probe-label"><span class="series-dot v20" aria-hidden="true"></span>Probe v2.0</div>
              <div class="pin-tag mono">GPIO 35 · <span id="benchV20Pct">--%</span></div>
            </div>
            <div class="bench-raw mono" id="benchV20Raw">----</div>
          </div>
        </div>
      </section>

      <!-- Calibration & Threshold Form -->
      <section class="panel" aria-labelledby="calHeading">
        <div class="panel-head">
          <div class="panel-title-wrap">
            <h2 class="panel-title" id="calHeading">Probe calibration &amp; alert</h2>
            <span class="panel-meta">Stored in ESP32 NVS flash</span>
          </div>
        </div>

        <form id="calForm" novalidate>
          <div class="cal-probes">
            <div class="cal-col">
              <div class="cal-col-head">
                <span class="probe-label"><span class="series-dot v12" aria-hidden="true"></span>Probe v1.2</span>
                <span class="pin-tag mono">GPIO 34</span>
              </div>
              <div class="capture-row">
                <button class="capture-btn" type="button" data-capture="v12-dry">Capture Dry (0%)</button>
                <button class="capture-btn" type="button" data-capture="v12-wet">Capture Wet (100%)</button>
              </div>
              <div class="field-pair">
                <div class="field">
                  <label for="inV12Dry">Dry raw (0%)</label>
                  <input class="num-input" id="inV12Dry" type="number" min="0" max="4095" step="1" inputmode="numeric" required>
                </div>
                <div class="field">
                  <label for="inV12Wet">Wet raw (100%)</label>
                  <input class="num-input" id="inV12Wet" type="number" min="0" max="4095" step="1" inputmode="numeric" required>
                </div>
              </div>
              <span class="span-note mono" id="spanV12">Span: -- counts</span>
            </div>

            <div class="cal-col">
              <div class="cal-col-head">
                <span class="probe-label"><span class="series-dot v20" aria-hidden="true"></span>Probe v2.0</span>
                <span class="pin-tag mono">GPIO 35</span>
              </div>
              <div class="capture-row">
                <button class="capture-btn" type="button" data-capture="v20-dry">Capture Dry (0%)</button>
                <button class="capture-btn" type="button" data-capture="v20-wet">Capture Wet (100%)</button>
              </div>
              <div class="field-pair">
                <div class="field">
                  <label for="inV20Dry">Dry raw (0%)</label>
                  <input class="num-input" id="inV20Dry" type="number" min="0" max="4095" step="1" inputmode="numeric" required>
                </div>
                <div class="field">
                  <label for="inV20Wet">Wet raw (100%)</label>
                  <input class="num-input" id="inV20Wet" type="number" min="0" max="4095" step="1" inputmode="numeric" required>
                </div>
              </div>
              <span class="span-note mono" id="spanV20">Span: -- counts</span>
            </div>
          </div>

          <div class="threshold-band">
            <div class="threshold-top">
              <label for="inThreshold" class="probe-label">Low-moisture alert threshold</label>
              <strong class="tnum" id="thresholdReadout">30%</strong>
            </div>
            <div class="threshold-ctrl">
              <input class="range-input" id="rangeThreshold" type="range" min="0" max="100" step="1" value="30" aria-label="Low-moisture alert slider">
              <input class="num-input" id="inThreshold" type="number" min="0" max="100" step="1" inputmode="numeric" value="30" required>
            </div>
            <span class="panel-meta">Triggers alerts and shades the moisture track and history chart below this level.</span>
          </div>

          <div class="cal-footer">
            <div class="cal-actions">
              <button class="btn-primary" id="saveBtn" type="submit">Save to ESP32 NVS</button>
              <button class="btn-secondary" id="resetBtn" type="button">Reset Defaults</button>
            </div>
            <p class="cal-feedback" id="calFeedback" role="status" aria-live="polite"></p>
          </div>
        </form>
      </section>

    </div>
  </section>
</main>

<footer class="site-footer">
  <span>ESP32 DevKit V1 · Local LAN · Offline UI</span>
  <span class="mono" id="footerDeviceMeta">GPIO 34 · GPIO 35 · I2C 0x23</span>
</footer>

<script>
(function () {
  'use strict';

  var POLL_MS = 2000;
  var MAX_POINTS = 60;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    activeTab: 'monitor',
    paused: false,
    polling: false,
    saving: false,
    showLux: false,
    formHydrated: false,
    failCount: 0,
    latest: null,
    history: [],
    hoverIdx: -1,
    resetArmed: false,
    resetTimer: null
  };

  // ---- Theme ----
  var ICON_MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>';
  var ICON_SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>';

  function syncThemeIcon() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('themeIcon').innerHTML = dark ? ICON_SUN : ICON_MOON;
    $('themeBtn').setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  }

  $('themeBtn').addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('plant-ui-theme', next); } catch (e) {}
    syncThemeIcon();
    drawChart();
  });
  syncThemeIcon();

  // ---- View Tabs (Monitor | Calibrate) ----
  function switchTab(tab, focusTab) {
    state.activeTab = tab;
    var isMon = tab === 'monitor';
    $('tabBtnMonitor').setAttribute('aria-selected', String(isMon));
    $('tabBtnMonitor').tabIndex = isMon ? 0 : -1;
    $('tabBtnCalibrate').setAttribute('aria-selected', String(!isMon));
    $('tabBtnCalibrate').tabIndex = isMon ? -1 : 0;
    $('panelMonitor').hidden = !isMon;
    $('panelCalibrate').hidden = isMon;
    if (focusTab) {
      (isMon ? $('tabBtnMonitor') : $('tabBtnCalibrate')).focus();
    }
    if (state.latest) {
      renderAlerts(state.latest);
    }
    if (isMon) {
      requestAnimationFrame(drawChart);
    }
  }

  $('tabBtnMonitor').addEventListener('click', function () { switchTab('monitor', false); });
  $('tabBtnCalibrate').addEventListener('click', function () { switchTab('calibrate', false); });

  document.querySelector('.nav-tabs').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      switchTab(state.activeTab === 'monitor' ? 'calibrate' : 'monitor', true);
    }
  });

  // ---- Helpers ----
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function formatUptime(sec) {
    if (typeof sec !== 'number' || !isFinite(sec)) return '--:--';
    var s = Math.max(0, Math.floor(sec));
    var d = Math.floor(s / 86400);
    var h = Math.floor((s % 86400) / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + pad(m) + 'm';
    return pad(m) + 'm ' + pad(r) + 's';
  }

  function classifyLux(lux, ok) {
    if (!ok || lux === null || typeof lux !== 'number' || !isFinite(lux)) {
      return { label: 'Offline', zone: '', cls: 'danger', hint: 'Check 3.3V power and SDA (21) / SCL (22)', pos: 0 };
    }
    var pos = 0;
    if (lux <= 50) {
      pos = (Math.log10(1 + Math.max(0, lux)) / Math.log10(51)) * 25;
      return { label: 'Dark', zone: 'Dark', cls: '', hint: 'Low ambient light (< 50 lx)', pos: clamp(pos, 0, 25) };
    }
    if (lux < 500) {
      pos = 25 + ((Math.log10(lux) - Math.log10(50)) / (Math.log10(500) - Math.log10(50))) * 25;
      return { label: 'Shade', zone: 'Shade', cls: '', hint: 'Indoor shade (50–500 lx)', pos: clamp(pos, 25, 50) };
    }
    if (lux < 5000) {
      pos = 50 + ((Math.log10(lux) - Math.log10(500)) / (Math.log10(5000) - Math.log10(500))) * 25;
      return { label: 'Indirect', zone: 'Indirect', cls: 'ok', hint: 'Bright indirect daylight (500–5,000 lx)', pos: clamp(pos, 50, 75) };
    }
    pos = 75 + Math.min(1, Math.log10(lux / 5000)) * 25;
    return { label: 'Bright Sun', zone: 'Bright', cls: 'lux', hint: 'Direct sun exposure (5,000+ lx)', pos: clamp(pos, 75, 100) };
  }

  function formatLux(lux) {
    if (lux >= 10000) return Math.round(lux).toLocaleString();
    if (lux >= 100) return lux.toFixed(0);
    return lux.toFixed(1);
  }

  function formatTime(dt) {
    var p = function (n) { return n < 10 ? '0' + n : String(n); };
    return p(dt.getHours()) + ':' + p(dt.getMinutes()) + ':' + p(dt.getSeconds());
  }

  function setConnStatus(mode, label) {
    $('connBadge').setAttribute('data-state', mode);
    $('connLabel').textContent = label;
    var bc = $('benchPollChip');
    if (mode === 'paused') {
      bc.textContent = 'Paused';
      bc.className = 'status-chip lux';
    } else if (mode === 'err') {
      bc.textContent = 'Reconnecting';
      bc.className = 'status-chip danger';
    } else {
      bc.textContent = 'Live · 2s';
      bc.className = 'status-chip ok';
    }
  }

  function positionPin(el, pct) {
    var clamped = clamp(pct, 0, 100);
    el.style.left = clamped + '%';
    el.classList.remove('align-left', 'align-right');
    if (clamped < 14) el.classList.add('align-left');
    else if (clamped > 86) el.classList.add('align-right');
  }

  function updateSpanHelpers() {
    var d12 = Number($('inV12Dry').value);
    var w12 = Number($('inV12Wet').value);
    var d20 = Number($('inV20Dry').value);
    var w20 = Number($('inV20Wet').value);
    $('spanV12').textContent = (isFinite(d12) && isFinite(w12))
      ? 'Span: ' + Math.abs(Math.round(d12 - w12)) + ' ADC counts'
      : 'Span: -- counts';
    $('spanV20').textContent = (isFinite(d20) && isFinite(w20))
      ? 'Span: ' + Math.abs(Math.round(d20 - w20)) + ' ADC counts'
      : 'Span: -- counts';
  }

  // ---- Alerts ----
  var ICON_ALERT = '<svg class="alert-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
  var ICON_WIFI_OFF = '<svg class="alert-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M12 20h.01"/></svg>';

  function renderAlerts(data) {
    var stack = $('alertStack');
    stack.innerHTML = '';

    if (state.failCount >= 2) {
      var conn = document.createElement('div');
      conn.className = 'alert-item';
      conn.innerHTML = '<div class="alert-main">' + ICON_WIFI_OFF +
        '<span>Cannot reach ESP32 at <span class="mono">/api/data</span>. Check Wi-Fi connection or power; retrying automatically.</span></div>';
      stack.appendChild(conn);
    }

    if (!data) return;

    var thr = data.alert_threshold;
    var dryList = [];
    if (data.v1_2.percent < thr) dryList.push('v1.2 (' + data.v1_2.percent.toFixed(1) + '%)');
    if (data.v2_0.percent < thr) dryList.push('v2.0 (' + data.v2_0.percent.toFixed(1) + '%)');

    if (dryList.length > 0) {
      var dryEl = document.createElement('div');
      dryEl.className = 'alert-item';
      dryEl.innerHTML = '<div class="alert-main">' + ICON_ALERT +
        '<span><strong>Low moisture:</strong> ' + dryList.join(' and ') + ' below ' + thr + '% threshold.</span></div>';
      if (state.activeTab === 'monitor') {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'alert-action';
        btn.textContent = 'Calibrate';
        btn.addEventListener('click', function () { switchTab('calibrate', false); });
        dryEl.appendChild(btn);
      }
      stack.appendChild(dryEl);
    }

    if (data.bh1750_ok === false || data.lux === null) {
      var luxEl = document.createElement('div');
      luxEl.className = 'alert-item warn';
      luxEl.innerHTML = '<div class="alert-main">' + ICON_ALERT +
        '<span><strong>BH1750 offline</strong> at I2C 0x23. Verify 3.3V power, GND, SDA (GPIO 21), and SCL (GPIO 22).</span></div>';
      stack.appendChild(luxEl);
    }
  }

  // ---- Render Live Telemetry ----
  function renderTelemetry(data) {
    var thr = data.alert_threshold;
    var p12 = clamp(data.v1_2.percent, 0, 100);
    var p20 = clamp(data.v2_0.percent, 0, 100);
    var dry12 = p12 < thr;
    var dry20 = p20 < thr;

    // Header device telemetry
    $('rssiText').textContent = data.rssi + ' dBm';
    $('uptimeText').textContent = formatUptime(data.uptime_s);
    $('footerDeviceMeta').textContent = 'RSSI ' + data.rssi + ' dBm · Up ' + formatUptime(data.uptime_s) + ' · GPIO 34/35 · 0x23';

    // Unified Dual-Probe Track
    $('thresholdMeta').textContent = 'Alert below ' + thr + '%';
    $('legendAlert').textContent = 'Alert (' + thr + '%)';
    $('trackAlertZone').style.width = thr + '%';
    $('trackThreshold').style.left = thr + '%';

    var lo = Math.min(p12, p20);
    var hi = Math.max(p12, p20);
    $('trackDriftSpan').style.left = lo + '%';
    $('trackDriftSpan').style.width = Math.max(0, hi - lo) + '%';

    $('needleV12').style.left = p12 + '%';
    $('needleV20').style.left = p20 + '%';
    $('pinV12').textContent = 'v1.2 · ' + p12.toFixed(1) + '%';
    $('pinV20').textContent = 'v2.0 · ' + p20.toFixed(1) + '%';
    positionPin($('pinV12'), p12);
    positionPin($('pinV20'), p20);

    var chip = $('moistureStateChip');
    if (dry12 || dry20) {
      chip.textContent = (dry12 && dry20) ? 'Both probes dry' : (dry12 ? 'v1.2 low' : 'v2.0 low');
      chip.className = 'status-chip danger';
    } else {
      chip.textContent = 'Above threshold';
      chip.className = 'status-chip ok';
    }

    // Comparative Probe Table
    $('v12Pct').textContent = p12.toFixed(1);
    $('v12Pct').classList.toggle('is-dry', dry12);
    $('v12Raw').textContent = data.v1_2.raw;
    $('v12Cal').textContent = data.v1_2.dry + '–' + data.v1_2.wet;

    $('v20Pct').textContent = p20.toFixed(1);
    $('v20Pct').classList.toggle('is-dry', dry20);
    $('v20Raw').textContent = data.v2_0.raw;
    $('v20Cal').textContent = data.v2_0.dry + '–' + data.v2_0.wet;

    var diffPct = Math.abs(p12 - p20);
    var diffRaw = Math.abs(data.v1_2.raw - data.v2_0.raw);
    $('driftPct').textContent = diffPct.toFixed(1) + '%';
    $('driftRaw').textContent = diffRaw + ' ADC';
    $('driftDir').textContent = diffPct < 0.5 ? 'Aligned' : (p12 > p20 ? 'v1.2 higher' : 'v2.0 higher');

    // Bench live readouts on Calibrate tab
    $('benchV12Raw').textContent = data.v1_2.raw;
    $('benchV12Pct').textContent = p12.toFixed(1) + '%';
    $('benchV20Raw').textContent = data.v2_0.raw;
    $('benchV20Pct').textContent = p20.toFixed(1) + '%';

    // Ambient Light & Daylight Spectrum
    var luxOk = data.bh1750_ok !== false && data.lux !== null;
    var info = classifyLux(data.lux, luxOk);
    $('luxVal').textContent = luxOk ? formatLux(data.lux) : 'Offline';
    $('luxVal').classList.toggle('is-offline', !luxOk);
    $('luxUnit').hidden = !luxOk;
    $('luxHint').textContent = info.hint;
    $('luxBadge').textContent = info.label;
    $('luxBadge').className = 'status-chip' + (info.cls ? ' ' + info.cls : '');

    $('spectrumWrap').classList.toggle('is-offline', !luxOk);
    $('luxPointer').style.left = info.pos + '%';
    var zones = ['Dark', 'Shade', 'Indirect', 'Bright'];
    for (var i = 0; i < zones.length; i++) {
      var z = zones[i];
      var active = luxOk && info.zone === z;
      $('seg' + z).classList.toggle('active', active);
      $('lbl' + z).setAttribute('data-active', String(active));
    }

    // Hydrate Calibration Form once on initial fetch
    if (!state.formHydrated) {
      $('inV12Dry').value = data.v1_2.dry;
      $('inV12Wet').value = data.v1_2.wet;
      $('inV20Dry').value = data.v2_0.dry;
      $('inV20Wet').value = data.v2_0.wet;
      $('inThreshold').value = thr;
      $('rangeThreshold').value = thr;
      $('thresholdReadout').textContent = thr + '%';
      updateSpanHelpers();
      state.formHydrated = true;
    }

    renderAlerts(data);
  }

  // ---- High-DPI Rolling Telemetry Chart ----
  var canvas = $('historyChart');
  var ctx = canvas.getContext('2d');
  var chartGeom = { padL: 40, padR: 16, padT: 14, padB: 26, w: 0, h: 0, plotW: 0, plotH: 0 };

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function drawChart() {
    var rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    var w = Math.floor(rect.width);
    var h = Math.floor(rect.height);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var pts = state.history;
    $('chartCount').textContent = pts.length + ' / ' + MAX_POINTS + ' pts · 2s';

    var cBorder = cssVar('--border');
    var cMuted = cssVar('--text-muted');
    var cV12 = cssVar('--v12');
    var cV20 = cssVar('--v20');
    var cLux = cssVar('--lux');
    var cDanger = cssVar('--danger');
    var cDangerTrack = cssVar('--danger-track');
    var cSurface = cssVar('--surface');

    var padL = 38;
    var padR = state.showLux ? 48 : 14;
    var padT = 12;
    var padB = 24;
    var plotW = Math.max(10, w - padL - padR);
    var plotH = Math.max(10, h - padT - padB);
    chartGeom = { padL: padL, padR: padR, padT: padT, padB: padB, w: w, h: h, plotW: plotW, plotH: plotH };

    var yForPct = function (pct) { return padT + (1 - clamp(pct, 0, 100) / 100) * plotH; };

    // Shaded below-threshold zone
    var thr = state.latest ? state.latest.alert_threshold : 30;
    var thrY = yForPct(thr);
    ctx.fillStyle = cDangerTrack;
    ctx.fillRect(padL, thrY, plotW, padT + plotH - thrY);

    // Horizontal gridlines & left Y axis labels
    ctx.font = '11px ' + cssVar('--font-mono');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var ticks = [0, 25, 50, 75, 100];
    for (var i = 0; i < ticks.length; i++) {
      var ty = Math.round(yForPct(ticks[i])) + 0.5;
      ctx.strokeStyle = cBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, ty);
      ctx.lineTo(padL + plotW, ty);
      ctx.stroke();

      ctx.fillStyle = cMuted;
      ctx.fillText(ticks[i] + '%', padL - 7, ty);
    }

    // Dashed alert threshold rule
    ctx.save();
    ctx.strokeStyle = cDanger;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, thrY);
    ctx.lineTo(padL + plotW, thrY);
    ctx.stroke();
    ctx.restore();

    if (pts.length === 0) {
      ctx.fillStyle = cMuted;
      ctx.font = '13px ' + cssVar('--font-sans');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Collecting live sensor readings every 2 seconds...', padL + plotW / 2, padT + plotH / 2);
      return;
    }

    var xForIdx = function (idx) {
      if (pts.length === 1) return padL + plotW / 2;
      return padL + (idx / (pts.length - 1)) * plotW;
    };

    // Optional Lux secondary curve
    if (state.showLux) {
      var maxLux = 100;
      for (var k = 0; k < pts.length; k++) {
        if (pts[k].lux !== null && pts[k].lux > maxLux) maxLux = pts[k].lux;
      }
      maxLux = Math.ceil(maxLux * 1.15);
      var yForLux = function (lx) { return padT + (1 - clamp(lx / maxLux, 0, 1)) * plotH; };

      ctx.fillStyle = cLux;
      ctx.font = '10.5px ' + cssVar('--font-mono');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(maxLux >= 1000 ? (maxLux / 1000).toFixed(1) + 'k' : String(maxLux), padL + plotW + 6, padT + 4);
      ctx.fillText('0 lx', padL + plotW + 6, padT + plotH);

      ctx.save();
      ctx.strokeStyle = cLux;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      var started = false;
      for (var j = 0; j < pts.length; j++) {
        if (pts[j].lux === null) { started = false; continue; }
        var lx = xForIdx(j);
        var ly = yForLux(pts[j].lux);
        if (!started) { ctx.moveTo(lx, ly); started = true; }
        else ctx.lineTo(lx, ly);
      }
      ctx.stroke();
      ctx.restore();
    }

    function strokeSeries(key, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (var n = 0; n < pts.length; n++) {
        var sx = xForIdx(n);
        var sy = yForPct(pts[n][key]);
        if (n === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Latest sample point marker
      var last = pts.length - 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(xForIdx(last), yForPct(pts[last][key]), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    strokeSeries('v12Pct', cV12);
    strokeSeries('v20Pct', cV20);

    // X-axis time ticks (start, middle, latest)
    ctx.fillStyle = cMuted;
    ctx.font = '11px ' + cssVar('--font-mono');
    ctx.textBaseline = 'top';
    var yLbl = padT + plotH + 7;
    ctx.textAlign = 'left';
    ctx.fillText(formatTime(pts[0].t), padL, yLbl);
    if (pts.length >= 6) {
      var mid = Math.floor((pts.length - 1) / 2);
      ctx.textAlign = 'center';
      ctx.fillText(formatTime(pts[mid].t), xForIdx(mid), yLbl);
    }
    if (pts.length > 1) {
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(pts[pts.length - 1].t), padL + plotW, yLbl);
    }

    // Hover / touch crosshair
    if (state.hoverIdx >= 0 && state.hoverIdx < pts.length) {
      var hx = xForIdx(state.hoverIdx);
      var hp = pts[state.hoverIdx];

      ctx.strokeStyle = cMuted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + plotH);
      ctx.stroke();

      var drawDot = function (y, col) {
        ctx.fillStyle = cSurface;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(hx, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };
      drawDot(yForPct(hp.v12Pct), cV12);
      drawDot(yForPct(hp.v20Pct), cV20);
    }
  }

  function updateTooltip(clientX) {
    var pts = state.history;
    var tip = $('chartTooltip');
    if (pts.length === 0) {
      tip.classList.remove('visible');
      return;
    }
    var rect = canvas.getBoundingClientRect();
    var relX = clientX - rect.left - chartGeom.padL;
    var ratio = clamp(relX / chartGeom.plotW, 0, 1);
    var idx = pts.length === 1 ? 0 : Math.round(ratio * (pts.length - 1));
    state.hoverIdx = idx;
    drawChart();

    var p = pts[idx];
    var diff = Math.abs(p.v12Pct - p.v20Pct).toFixed(1);
    var luxTxt = p.lux !== null ? formatLux(p.lux) + ' lx' : 'Offline';
    tip.innerHTML =
      '<div class="tt-time">' + formatTime(p.t) + '</div>' +
      '<div class="tt-row"><span class="k"><span class="series-dot v12"></span>v1.2</span><span>' + p.v12Pct.toFixed(1) + '% (' + p.v12Raw + ')</span></div>' +
      '<div class="tt-row"><span class="k"><span class="series-dot v20"></span>v2.0</span><span>' + p.v20Pct.toFixed(1) + '% (' + p.v20Raw + ')</span></div>' +
      '<div class="tt-row"><span class="k">Drift</span><span>' + diff + '%</span></div>' +
      '<div class="tt-row"><span class="k"><span class="series-dot lux"></span>Light</span><span>' + luxTxt + '</span></div>';
    tip.classList.add('visible');

    var stageW = $('chartStage').clientWidth;
    var tipW = tip.offsetWidth || 175;
    var stageX = 14 + chartGeom.padL + (pts.length === 1 ? chartGeom.plotW / 2 : (idx / (pts.length - 1)) * chartGeom.plotW);
    var left = (stageX + tipW + 18 > stageW) ? Math.max(12, stageX - tipW - 12) : stageX + 12;
    tip.style.left = left + 'px';
  }

  function hideTooltip() {
    state.hoverIdx = -1;
    $('chartTooltip').classList.remove('visible');
    drawChart();
  }

  canvas.addEventListener('pointermove', function (e) { updateTooltip(e.clientX); });
  canvas.addEventListener('pointerdown', function (e) { updateTooltip(e.clientX); });
  canvas.addEventListener('pointerleave', hideTooltip);

  $('luxToggleBtn').addEventListener('click', function () {
    state.showLux = !state.showLux;
    $('luxToggleBtn').setAttribute('aria-pressed', String(state.showLux));
    $('legendLux').hidden = !state.showLux;
    drawChart();
  });

  var ICON_PAUSE = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
  var ICON_PLAY = '<polygon points="6 4 20 12 6 20 6 4"/>';

  $('pauseBtn').addEventListener('click', function () {
    state.paused = !state.paused;
    $('pauseBtn').setAttribute('aria-pressed', String(state.paused));
    $('pauseIcon').innerHTML = state.paused ? ICON_PLAY : ICON_PAUSE;
    $('pauseText').textContent = state.paused ? 'Resume' : 'Pause';
    if (state.paused) {
      setConnStatus('paused', 'Paused');
    } else {
      setConnStatus('live', 'Live');
      pollData();
    }
  });

  $('clearBtn').addEventListener('click', function () {
    state.history = [];
    hideTooltip();
  });

  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      if (state.activeTab === 'monitor') drawChart();
    }).observe($('chartStage'));
  } else {
    window.addEventListener('resize', drawChart);
  }

  // ---- Polling Loop ----
  async function pollData() {
    if (state.paused || state.polling) return;
    state.polling = true;
    try {
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, 3500);
      var res = await fetch('/api/data', { cache: 'no-store', signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();

      state.failCount = 0;
      state.latest = data;
      setConnStatus('live', 'Live');

      state.history.push({
        t: new Date(),
        v12Pct: data.v1_2.percent,
        v12Raw: data.v1_2.raw,
        v20Pct: data.v2_0.percent,
        v20Raw: data.v2_0.raw,
        lux: data.bh1750_ok !== false ? data.lux : null
      });
      if (state.history.length > MAX_POINTS) state.history.shift();

      renderTelemetry(data);
      if (state.activeTab === 'monitor') drawChart();
    } catch (err) {
      state.failCount += 1;
      setConnStatus('err', 'Reconnecting');
      renderAlerts(state.latest);
    } finally {
      state.polling = false;
    }
  }

  // ---- Calibration API ----
  function setFeedback(msg, cls) {
    var el = $('calFeedback');
    el.textContent = msg;
    el.className = 'cal-feedback' + (cls ? ' ' + cls : '');
  }

  function setCalButtonsDisabled(disabled) {
    var btns = $('calForm').querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].disabled = disabled;
  }

  async function postCalibration(payload, successMsg) {
    if (state.saving) return;
    state.saving = true;
    setCalButtonsDisabled(true);
    setFeedback('Saving to ESP32 NVS...', '');

    try {
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, 5000);
      var res = await fetch('/api/calibrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);
      var body = await res.json();
      if (!res.ok || body.ok === false) {
        throw new Error(body.error || 'Request failed (' + res.status + ')');
      }

      $('inV12Dry').value = body.v1_2.dry;
      $('inV12Wet').value = body.v1_2.wet;
      $('inV20Dry').value = body.v2_0.dry;
      $('inV20Wet').value = body.v2_0.wet;
      $('inThreshold').value = body.alert_threshold;
      $('rangeThreshold').value = body.alert_threshold;
      $('thresholdReadout').textContent = body.alert_threshold + '%';
      updateSpanHelpers();
      state.formHydrated = true;

      if (state.latest) {
        state.latest.v1_2.dry = body.v1_2.dry;
        state.latest.v1_2.wet = body.v1_2.wet;
        state.latest.v2_0.dry = body.v2_0.dry;
        state.latest.v2_0.wet = body.v2_0.wet;
        state.latest.alert_threshold = body.alert_threshold;
        var mapPct = function (raw, dry, wet) {
          if (dry === wet) return 0;
          return clamp(Math.round(((dry - raw) / (dry - wet)) * 1000) / 10, 0, 100);
        };
        state.latest.v1_2.percent = mapPct(state.latest.v1_2.raw, body.v1_2.dry, body.v1_2.wet);
        state.latest.v2_0.percent = mapPct(state.latest.v2_0.raw, body.v2_0.dry, body.v2_0.wet);
        renderTelemetry(state.latest);
        if (state.activeTab === 'monitor') drawChart();
      }

      setFeedback(successMsg, 'ok');
      if (!state.paused) await pollData();
    } catch (err) {
      setFeedback('Error: ' + err.message, 'err');
    } finally {
      state.saving = false;
      setCalButtonsDisabled(false);
    }
  }

  ['inV12Dry', 'inV12Wet', 'inV20Dry', 'inV20Wet'].forEach(function (id) {
    $(id).addEventListener('input', updateSpanHelpers);
  });

  $('rangeThreshold').addEventListener('input', function (e) {
    $('inThreshold').value = e.target.value;
    $('thresholdReadout').textContent = e.target.value + '%';
  });

  $('inThreshold').addEventListener('input', function (e) {
    if (e.target.value.trim() === '') {
      $('thresholdReadout').textContent = '--%';
      return;
    }
    var v = clamp(Number(e.target.value) || 0, 0, 100);
    $('rangeThreshold').value = v;
    $('thresholdReadout').textContent = v + '%';
  });

  document.querySelectorAll('[data-capture]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!state.latest) {
        setFeedback('Wait for a live sensor reading before capturing calibration.', 'err');
        return;
      }
      var mode = btn.getAttribute('data-capture');
      if (mode === 'v12-dry') {
        var r1 = state.latest.v1_2.raw;
        postCalibration({ v1_2: { dry: r1 } }, 'Saved v1.2 Dry (0%) = ' + r1 + ' to NVS.');
      } else if (mode === 'v12-wet') {
        var r2 = state.latest.v1_2.raw;
        postCalibration({ v1_2: { wet: r2 } }, 'Saved v1.2 Wet (100%) = ' + r2 + ' to NVS.');
      } else if (mode === 'v20-dry') {
        var r3 = state.latest.v2_0.raw;
        postCalibration({ v2_0: { dry: r3 } }, 'Saved v2.0 Dry (0%) = ' + r3 + ' to NVS.');
      } else if (mode === 'v20-wet') {
        var r4 = state.latest.v2_0.raw;
        postCalibration({ v2_0: { wet: r4 } }, 'Saved v2.0 Wet (100%) = ' + r4 + ' to NVS.');
      }
    });
  });

  $('calForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var rawInputs = [
      $('inV12Dry').value,
      $('inV12Wet').value,
      $('inV20Dry').value,
      $('inV20Wet').value,
      $('inThreshold').value
    ];
    if (rawInputs.some(function (s) { return s.trim() === ''; })) {
      setFeedback('Fill in all calibration and threshold fields before saving.', 'err');
      return;
    }
    var nums = rawInputs.map(Number);
    if (nums.some(function (n) { return !isFinite(n); })) {
      setFeedback('Enter valid numbers for all calibration fields.', 'err');
      return;
    }
    var v12Dry = nums[0], v12Wet = nums[1], v20Dry = nums[2], v20Wet = nums[3], thr = nums[4];
    if (v12Dry < 0 || v12Dry > 4095 || v12Wet < 0 || v12Wet > 4095 ||
        v20Dry < 0 || v20Dry > 4095 || v20Wet < 0 || v20Wet > 4095) {
      setFeedback('Dry and Wet raw ADC values must be between 0 and 4095.', 'err');
      return;
    }
    if (v12Dry === v12Wet || v20Dry === v20Wet) {
      setFeedback('Dry and Wet raw values cannot be equal for the same sensor.', 'err');
      return;
    }
    if (thr < 0 || thr > 100) {
      setFeedback('Alert threshold must be between 0 and 100%.', 'err');
      return;
    }

    postCalibration({
      v1_2: { dry: Math.round(v12Dry), wet: Math.round(v12Wet) },
      v2_0: { dry: Math.round(v20Dry), wet: Math.round(v20Wet) },
      alert_threshold: Math.round(thr)
    }, 'Calibration and alert threshold saved to ESP32 NVS.');
  });

  $('resetBtn').addEventListener('click', function () {
    if (!state.resetArmed) {
      state.resetArmed = true;
      $('resetBtn').textContent = 'Confirm Reset?';
      $('resetBtn').classList.add('armed');
      setFeedback('Click "Confirm Reset?" again within 4 seconds to restore factory defaults.', '');
      clearTimeout(state.resetTimer);
      state.resetTimer = setTimeout(function () {
        state.resetArmed = false;
        $('resetBtn').textContent = 'Reset Defaults';
        $('resetBtn').classList.remove('armed');
      }, 4000);
      return;
    }
    clearTimeout(state.resetTimer);
    state.resetArmed = false;
    $('resetBtn').textContent = 'Reset Defaults';
    $('resetBtn').classList.remove('armed');
    postCalibration({ reset: true }, 'Restored factory default calibration to NVS.');
  });

  // Start live polling
  pollData();
  setInterval(pollData, POLL_MS);
})();
</script>
</body>
</html>
)PLANT_UI";
