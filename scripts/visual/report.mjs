/*
 * Self-contained HTML report for scripts/visual/compare.mjs.
 *
 * Everything (CSS, JS, manifest, images) is local to the report directory, so
 * the output can be opened from file:// or deployed anywhere without a server.
 */

const escapeHtml = value =>
  String(value).replace(
    /[&<>"']/g,
    character =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]
  );

const labelTitle = run => `${run.label} (${run.sha ? run.sha : 'unknown sha'})`;

const totalBadge = (status, count) =>
  `<span class="total ${status}"><span class="total-dot" aria-hidden="true"></span><b>${count}</b> ${status}</span>`;

const warningHtml = manifest => {
  if (manifest.comparable) {
    return '';
  }
  return `<p class="warning" id="run-warning"><strong>Runs are not directly comparable.</strong> ${escapeHtml(
    manifest.fingerprintDifferences.join('; ')
  )}</p>`;
};

const manifestScript = manifest =>
  JSON.stringify(manifest)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

const css = String.raw`
:root {
  color-scheme: dark;
  --bg: #0a0f1d;
  --panel: #111a2d;
  --panel-deep: #0c1424;
  --panel-hover: #16223a;
  --line: #223252;
  --line-strong: #344b74;
  --ink: #e8eefc;
  --muted: #96a6c6;
  --faint: #6f81a5;
  --accent: #4cc9f0;
  --changed: #fb7185;
  --new: #60a5fa;
  --missing: #fbbf24;
  --identical: #4ade80;
  --radius: 14px;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
* {
  box-sizing: border-box;
}
html {
  scroll-behavior: smooth;
}
body {
  margin: 0;
  min-width: 0;
  background:
    radial-gradient(1100px 520px at 12% -8%, #173152 0%, transparent 62%),
    var(--bg);
  color: var(--ink);
  font: 14px/1.5 var(--sans);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
button,
input {
  font: inherit;
  color: inherit;
}
button {
  cursor: pointer;
}
a {
  color: var(--accent);
}
img {
  max-width: 100%;
}
:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.skip-link {
  position: absolute;
  left: 12px;
  top: -48px;
  z-index: 50;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--accent);
  color: #04111d;
  font-weight: 600;
  text-decoration: none;
}
.skip-link:focus {
  top: 12px;
}

/* ---------------------------------------------------------------- header */
.page-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(10, 15, 29, 0.9);
  border-bottom: 1px solid var(--line);
  backdrop-filter: blur(14px);
}
.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 22px;
  flex-wrap: wrap;
  max-width: 1320px;
  margin: 0 auto;
  padding: 13px 24px;
}
.brand {
  min-width: 0;
}
.brand h1 {
  margin: 0;
  font-size: 20px;
  line-height: 1.15;
  letter-spacing: -0.015em;
  font-weight: 650;
}
.runs {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  margin: 5px 0 0;
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--muted);
}
.run-pill {
  max-width: 46ch;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 2px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--panel);
}
.run-pill.after {
  color: #d9f8ff;
  border-color: var(--line-strong);
}
.arrow {
  color: var(--faint);
}
.totals {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.total {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--panel);
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}
.total b {
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.total-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--faint);
}
.total.changed .total-dot {
  background: var(--changed);
}
.total.new .total-dot {
  background: var(--new);
}
.total.missing .total-dot {
  background: var(--missing);
}
.total.identical .total-dot {
  background: var(--identical);
}
.warning {
  margin: 0;
  padding: 8px 24px;
  border-top: 1px solid rgba(251, 191, 36, 0.35);
  background: rgba(251, 191, 36, 0.09);
  color: #fde68a;
  font-size: 12.5px;
  text-align: center;
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ main */
main {
  max-width: 1320px;
  margin: 0 auto;
  padding: 18px 24px 48px;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px 16px;
  flex-wrap: wrap;
  margin-bottom: 9px;
}
.filters,
.mode-switch {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--panel);
  color: var(--muted);
  font-size: 12.5px;
  line-height: 1.4;
  transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.chip:hover {
  border-color: var(--line-strong);
  background: var(--panel-hover);
  color: var(--ink);
}
.chip[aria-pressed="true"] {
  border-color: var(--accent);
  background: rgba(76, 201, 240, 0.14);
  color: #e3fbff;
}
.chip .n {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
}
.chip[aria-pressed="true"] .n {
  color: var(--accent);
}
.mode-switch {
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--panel);
}
.mode-btn {
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  font-size: 11.5px;
  white-space: nowrap;
  transition: background 0.12s ease, color 0.12s ease;
}
.mode-btn:hover {
  color: var(--ink);
  background: rgba(255, 255, 255, 0.05);
}
.mode-btn[aria-pressed="true"] {
  background: var(--line);
  color: var(--ink);
}
.search {
  margin-left: auto;
}
.search input {
  width: 210px;
  max-width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--ink);
  font-size: 12.5px;
}
.search input::placeholder {
  color: var(--faint);
}
.keyhint {
  margin: 0 0 20px;
  color: var(--faint);
  font-size: 11.5px;
}
kbd {
  display: inline-block;
  min-width: 1.5em;
  padding: 0 4px;
  border: 1px solid var(--line-strong);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--panel);
  color: var(--muted);
  font: 10.5px/1.5 var(--mono);
  text-align: center;
}

/* --------------------------------------------------------------- project */
.project {
  margin-top: 28px;
}
.project:first-child {
  margin-top: 4px;
}
.project-head {
  display: flex;
  align-items: baseline;
  gap: 8px 14px;
  flex-wrap: wrap;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}
.project-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: 0.02em;
}
.project-counts {
  display: flex;
  gap: 4px 10px;
  flex-wrap: wrap;
  color: var(--muted);
  font-size: 11.5px;
}
.project-counts .pc {
  white-space: nowrap;
}
.project-counts .pc b {
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.project-counts .pc.changed b {
  color: var(--changed);
}
.project-counts .pc.new b {
  color: var(--new);
}
.project-counts .pc.missing b {
  color: var(--missing);
}
.project-showing {
  margin-left: auto;
  color: var(--faint);
  font-size: 11.5px;
}

/* ----------------------------------------------------------------- cards */
.card {
  margin: 0 0 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: linear-gradient(180deg, var(--panel) 0%, #0f1729 100%);
  overflow: hidden;
  scroll-margin-top: 120px;
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}
.card:hover {
  border-color: var(--line-strong);
}
.card.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), 0 10px 34px rgba(0, 0, 0, 0.35);
}
.card.target {
  animation: target-pulse 1.5s ease-out 1;
}
@keyframes target-pulse {
  0% {
    box-shadow: 0 0 0 2px var(--accent), 0 0 0 8px rgba(76, 201, 240, 0.2);
  }
  100% {
    box-shadow: 0 0 0 1px transparent;
  }
}
.card-head {
  display: flex;
  align-items: center;
  gap: 10px 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  background: rgba(255, 255, 255, 0.014);
}
.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 340px;
  min-width: 0;
}
.card-title h3 {
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
  color: #dbe7ff;
  font: 600 12.5px/1.45 var(--mono);
}
.status-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--faint);
}
.card[data-status="changed"] .status-dot {
  background: var(--changed);
}
.card[data-status="new"] .status-dot {
  background: var(--new);
}
.card[data-status="missing"] .status-dot {
  background: var(--missing);
}
.card[data-status="identical"] .status-dot {
  background: var(--identical);
}
.badge {
  flex: none;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.055em;
  text-transform: uppercase;
}
.badge.changed {
  background: rgba(251, 113, 133, 0.16);
  color: #fecdd3;
}
.badge.new {
  background: rgba(96, 165, 250, 0.16);
  color: #bfdbfe;
}
.badge.missing {
  background: rgba(251, 191, 36, 0.15);
  color: #fde68a;
}
.badge.identical {
  background: rgba(74, 222, 128, 0.13);
  color: #bbf7d0;
}
.pixel-note {
  color: var(--muted);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.card-modes {
  margin-left: auto;
  flex: none;
}
.expand {
  flex: none;
  padding: 4px 9px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: transparent;
  color: var(--muted);
  font-size: 11.5px;
}
.expand:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}
.quiet-thumbs {
  display: flex;
  flex: none;
  gap: 4px;
}
.quiet-thumbs img {
  display: block;
  width: 64px;
  height: 42px;
  object-fit: contain;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: #060a13;
}
.card.quiet {
  background: var(--panel-deep);
}
.card.quiet .card-body {
  display: none;
  border-top: 1px solid var(--line);
}
.card.quiet.expanded .card-body {
  display: block;
}
.card.quiet:not(.expanded) .card-modes,
.card.quiet:not(.expanded) .pixel-note {
  display: none;
}
.quiet-group {
  margin: 22px 0 0;
}
.quiet-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 9px;
  color: var(--faint);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}
.quiet-title .n {
  padding: 0 6px;
  border: 1px solid var(--line);
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}
.skipped-note {
  margin: 8px 0 0;
  color: var(--faint);
  font-size: 11.5px;
}
.skipped-note code {
  color: var(--muted);
  font-family: var(--mono);
}

/* ----------------------------------------------------------------- stage */
.card-body {
  min-width: 0;
}
.stage {
  display: none;
  padding: 12px;
}
.card.mode-side .stage-side {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.card.mode-swipe .stage-swipe,
.card.mode-diff .stage-diff,
.card.mode-onion .stage-onion {
  display: block;
}
.shot {
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: #060a13;
}
.shot img {
  display: block;
  width: 100%;
  height: auto;
  max-height: clamp(200px, 52vw, 560px);
  object-fit: contain;
  background: #060a13;
}
.shot figcaption {
  padding: 5px 8px;
  border-top: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.02);
  color: var(--faint);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.shot.placeholder {
  align-items: center;
  justify-content: center;
  min-height: 180px;
  padding: 20px;
  border-style: dashed;
  color: var(--faint);
  font-size: 12px;
  text-align: center;
}
.shot.placeholder strong {
  display: block;
  margin-bottom: 2px;
  color: var(--muted);
  font-weight: 500;
}
.swipe-frame,
.onion-frame {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: #060a13;
}
.swipe-base,
.onion-base {
  display: block;
  width: 100%;
  height: auto;
  max-height: clamp(200px, 52vw, 560px);
  object-fit: contain;
  background: #060a13;
}
.swipe-after,
.onion-over {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-height: none;
  object-fit: contain;
}
.swipe-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--swipe, 50%);
  width: 2px;
  margin-left: -1px;
  background: var(--accent);
  box-shadow: 0 0 12px rgba(76, 201, 240, 0.9);
  pointer-events: none;
}
.swipe-handle::after {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 28px;
  height: 28px;
  content: "";
  transform: translate(-50%, -50%);
  border: 2px solid #06111d;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.55);
}
.overlay-tag {
  position: absolute;
  top: 8px;
  padding: 2px 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 5px;
  background: rgba(6, 12, 22, 0.75);
  color: #dbe7ff;
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  pointer-events: none;
}
.overlay-tag.before {
  left: 8px;
}
.overlay-tag.after {
  right: 8px;
}
.slider-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 2px 0;
  color: var(--muted);
  font-size: 11.5px;
}
.slider-row label {
  flex: none;
}
.slider-row input[type="range"] {
  flex: 1;
  min-width: 0;
  accent-color: var(--accent);
}
.diff-frame {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 9px;
  background-color: #0a0f1c;
  background-image:
    linear-gradient(45deg, #151f34 25%, transparent 25%),
    linear-gradient(-45deg, #151f34 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #151f34 75%),
    linear-gradient(-45deg, transparent 75%, #151f34 75%);
  background-size: 24px 24px;
  background-position: 0 0, 0 12px, 12px -12px, -12px 0;
}
.diff-frame img {
  display: block;
  width: 100%;
  height: auto;
  max-height: clamp(200px, 52vw, 560px);
  object-fit: contain;
  margin: 0 auto;
}
.stage-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 180px;
  padding: 24px;
  border: 1px dashed var(--line);
  border-radius: 9px;
  color: var(--faint);
  font-size: 12px;
  text-align: center;
}
.empty {
  margin: 32px 0;
  padding: 32px;
  border: 1px dashed var(--line);
  border-radius: var(--radius);
  color: var(--muted);
  text-align: center;
}
footer {
  margin-top: 34px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
  color: var(--faint);
  font-size: 11.5px;
}

/* ----------------------------------------------------------------- embed */
.embed .page-header {
  position: static;
}
.embed .header-row {
  padding: 8px 12px;
}
.embed .brand {
  display: none;
}
.embed .warning {
  padding: 6px 12px;
}
.embed main {
  padding: 10px 12px 24px;
}
.embed .toolbar {
  margin-bottom: 6px;
}
.embed .keyhint,
.embed footer {
  display: none;
}
.embed .project {
  margin-top: 18px;
}
.embed .card {
  margin-bottom: 12px;
}
.embed .stage {
  padding: 8px;
}
.embed .shot img,
.embed .swipe-base,
.embed .onion-base,
.embed .diff-frame img {
  max-height: clamp(180px, 46vw, 500px);
}

@media (max-width: 760px) {
  .header-row,
  main {
    padding-left: 14px;
    padding-right: 14px;
  }
  .brand h1 {
    font-size: 18px;
  }
  .totals {
    gap: 4px;
  }
  .total {
    padding: 3px 7px;
    font-size: 11px;
  }
  .card-title {
    flex-basis: 100%;
  }
  .card-modes {
    margin-left: 0;
  }
  .search {
    margin-left: 0;
  }
  .search input {
    width: 180px;
  }
  .card-head {
    align-items: flex-start;
  }
  .quiet-thumbs img {
    width: 54px;
    height: 36px;
  }
  .project-showing {
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  .card,
  .card.target {
    animation: none;
    transition: none;
  }
}
`;

const clientJs = String.raw`
(function () {
  'use strict';

  var manifest = JSON.parse(document.getElementById('manifest').textContent);
  var MODES = [
    { key: 'side', label: 'Side by side' },
    { key: 'swipe', label: 'Swipe' },
    { key: 'diff', label: 'Diff only' },
    { key: 'onion', label: 'Onion' }
  ];
  var FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'changed', label: 'Changed' },
    { key: 'new', label: 'New' },
    { key: 'missing', label: 'Missing' },
    { key: 'identical', label: 'Identical' }
  ];

  var state = { status: 'all', query: '', mode: 'side', selected: null };
  var cards = [];
  var cardByKey = new Map();
  var uid = 0;

  var root = document.getElementById('projects');
  var filtersEl = document.getElementById('status-filters');
  var modeEl = document.getElementById('mode-switch');
  var searchEl = document.getElementById('search');
  var emptyEl = document.getElementById('empty');

  if (new URLSearchParams(window.location.search).get('embed') === '1') {
    document.documentElement.classList.add('embed');
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[character];
    });
  }

  function nextUid() {
    uid += 1;
    return 'v' + uid;
  }

  function formatInt(value) {
    return typeof value === 'number' ? value.toLocaleString('en-US') : '';
  }

  function formatPercent(value) {
    if (typeof value !== 'number' || !isFinite(value)) {
      return '';
    }
    if (value > 0 && value < 0.01) {
      return '<0.01%';
    }
    return value.toFixed(2) + '%';
  }

  function modeButtonHtml(mode, index, active) {
    return (
      '<button type="button" class="mode-btn" data-mode="' +
      mode.key +
      '" aria-pressed="' +
      (active ? 'true' : 'false') +
      '" title="' +
      esc(mode.label) +
      ' (key ' +
      (index + 1) +
      ')">' +
      esc(mode.label === 'Side by side' ? 'Side' : mode.label) +
      '</button>'
    );
  }

  function modeButtonsHtml(active) {
    return MODES.map(function (mode, index) {
      return modeButtonHtml(mode, index, mode.key === active);
    }).join('');
  }

  function sizeAttrs(width, height) {
    return width && height
      ? ' width="' + width + '" height="' + height + '"'
      : '';
  }

  function shotHtml(side, entry, project) {
    var src = side === 'before' ? entry.before : entry.after;
    var label = side === 'before' ? 'Before' : 'After';
    var width = side === 'before' ? entry.widthA : entry.widthB;
    var height = side === 'before' ? entry.heightA : entry.heightB;
    if (!src) {
      return (
        '<figure class="shot placeholder"><div><strong>Not present</strong>' +
        esc(label.toLowerCase()) +
        '</div></figure>'
      );
    }
    return (
      '<figure class="shot"><img' +
      sizeAttrs(width, height) +
      ' src="' +
      esc(src) +
      '" alt="' +
      esc(label + ': ' + project + ' ' + entry.id) +
      '"><figcaption>' +
      label +
      '</figcaption></figure>'
    );
  }

  function placeholderHtml(label, reason) {
    return (
      '<div class="stage-placeholder"><div><strong>' +
      esc(label) +
      '</strong><br>' +
      esc(reason) +
      '</div></div>'
    );
  }

  function swipeHtml(entry, project) {
    if (!entry.before || !entry.after) {
      return placeholderHtml('Swipe', 'Needs both a before and an after image.');
    }
    var id = nextUid();
    return (
      '<div class="swipe-frame" style="--swipe: 50%">' +
      '<img class="swipe-base"' +
      sizeAttrs(entry.widthA, entry.heightA) +
      ' src="' +
      esc(entry.before) +
      '" alt="' +
      esc('Before: ' + project + ' ' + entry.id) +
      '">' +
      '<img class="swipe-after" src="' +
      esc(entry.after) +
      '" alt="' +
      esc('After: ' + project + ' ' + entry.id) +
      '" style="clip-path: inset(0 0 0 50%)">' +
      '<span class="overlay-tag before">before</span>' +
      '<span class="overlay-tag after">after</span>' +
      '<span class="swipe-handle" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="slider-row"><label for="' +
      id +
      '">Split position</label><input id="' +
      id +
      '" type="range" min="0" max="100" step="1" value="50" data-swipe></div>'
    );
  }

  function diffHtml(entry, project) {
    if (!entry.diff) {
      return placeholderHtml(
        'Diff',
        entry.status === 'identical'
          ? 'No pixel differences.'
          : 'No diff image available for this screenshot.'
      );
    }
    return (
      '<div class="diff-frame"><img' +
      sizeAttrs(entry.widthB, entry.heightB) +
      ' src="' +
      esc(entry.diff) +
      '" alt="' +
      esc('Diff: ' + project + ' ' + entry.id) +
      '"></div>'
    );
  }

  function onionHtml(entry, project) {
    if (!entry.before || !entry.after) {
      return placeholderHtml('Onion', 'Needs both a before and an after image.');
    }
    var id = nextUid();
    return (
      '<div class="onion-frame">' +
      '<img class="onion-base"' +
      sizeAttrs(entry.widthA, entry.heightA) +
      ' src="' +
      esc(entry.before) +
      '" alt="' +
      esc('Before: ' + project + ' ' + entry.id) +
      '">' +
      '<img class="onion-over" src="' +
      esc(entry.after) +
      '" alt="' +
      esc('After: ' + project + ' ' + entry.id) +
      '" style="opacity: 0.5">' +
      '<span class="overlay-tag before">before</span>' +
      '<span class="overlay-tag after">after</span>' +
      '</div>' +
      '<div class="slider-row"><label for="' +
      id +
      '">After opacity</label><input id="' +
      id +
      '" type="range" min="0" max="100" step="1" value="50" data-onion></div>'
    );
  }

  function quietThumbHtml(side, entry, project) {
    var src = side === 'before' ? entry.before : entry.after;
    if (!src) {
      return '';
    }
    return (
      '<img src="' +
      esc(src) +
      '" alt="' +
      esc(
        (side === 'before' ? 'Before' : 'After') +
          ' thumbnail: ' +
          project +
          ' ' +
          entry.id
      ) +
      '">'
    );
  }

  function entryHtml(project, entry) {
    var quiet = entry.status === 'identical';
    var key = project + '/' + entry.id;
    var localUid = nextUid();
    var pixel = '';
    if (entry.status === 'changed') {
      pixel =
        entry.pixels !== null && entry.pixels !== undefined
          ? formatInt(entry.pixels) + ' px \u00b7 ' + formatPercent(entry.percent)
          : entry.reason || 'dimensions changed';
    } else if (entry.reason) {
      pixel = entry.reason;
    }

    var head = '<div class="card-head">';
    if (quiet) {
      head +=
        '<div class="quiet-thumbs">' +
        quietThumbHtml('before', entry, project) +
        quietThumbHtml('after', entry, project) +
        '</div>';
    }
    head +=
      '<div class="card-title"><span class="status-dot" aria-hidden="true"></span>' +
      '<h3 id="title-' +
      localUid +
      '">' +
      esc(entry.id) +
      '</h3><span class="badge ' +
      entry.status +
      '">' +
      entry.status +
      '</span><span class="pixel-note">' +
      esc(pixel) +
      '</span></div>' +
      '<div class="card-modes mode-switch" role="group" aria-label="' +
      esc('View mode for ' + key) +
      '">' +
      modeButtonsHtml('side') +
      '</div>';
    if (quiet) {
      head +=
        '<button type="button" class="expand" aria-expanded="false">Compare</button>';
    }
    head += '</div>';

    var body =
      '<div class="card-body">' +
      '<div class="stage stage-side" data-pane="side">' +
      shotHtml('before', entry, project) +
      shotHtml('after', entry, project) +
      '</div>' +
      '<div class="stage stage-swipe" data-pane="swipe">' +
      swipeHtml(entry, project) +
      '</div>' +
      '<div class="stage stage-diff" data-pane="diff">' +
      diffHtml(entry, project) +
      '</div>' +
      '<div class="stage stage-onion" data-pane="onion">' +
      onionHtml(entry, project) +
      '</div>' +
      '</div>';

    return (
      '<article class="card' +
      (quiet ? ' quiet' : '') +
      ' mode-side" id="card-' +
      localUid +
      '" data-key="' +
      esc(key) +
      '" data-project="' +
      esc(project) +
      '" data-id="' +
      esc(entry.id) +
      '" data-status="' +
      entry.status +
      '" tabindex="-1" aria-labelledby="title-' +
      localUid +
      '">' +
      head +
      body +
      '</article>'
    );
  }

  function projectHtml(project) {
    var normal = project.entries
      .filter(function (entry) {
        return entry.status !== 'identical';
      })
      .sort(function (first, second) {
        var order = { changed: 0, new: 1, missing: 2 };
        var difference = order[first.status] - order[second.status];
        return difference !== 0 ? difference : first.id.localeCompare(second.id);
      });
    var identical = project.entries.filter(function (entry) {
      return entry.status === 'identical';
    });
    var counts = ['identical', 'changed', 'new', 'missing']
      .filter(function (key) {
        return project.counts[key] > 0;
      })
      .map(function (key) {
        return (
          '<span class="pc ' +
          key +
          '"><b>' +
          project.counts[key] +
          '</b> ' +
          key +
          '</span>'
        );
      })
      .join('');

    var body = normal.map(function (entry) {
      return entryHtml(project.name, entry);
    }).join('');

    if (identical.length) {
      body +=
        '<section class="quiet-group"><h3 class="quiet-title">Identical <span class="n">' +
        identical.length +
        '</span></h3>' +
        identical.map(function (entry) {
          return entryHtml(project.name, entry);
        }).join('') +
        '</section>';
    }

    if (project.skipped.length) {
      body +=
        '<p class="skipped-note"><strong>Skipped</strong> (no screenshot in this project): ' +
        project.skipped.map(function (story) {
          return '<code>' + esc(story) + '</code>';
        }).join(', ') +
        '</p>';
    }

    return (
      '<section class="project" data-project="' +
      esc(project.name) +
      '"><header class="project-head"><h2>' +
      esc(project.name) +
      '</h2><div class="project-counts">' +
      counts +
      '</div><span class="project-showing"></span></header>' +
      body +
      '</section>'
    );
  }

  function filterCount(key) {
    if (key === 'all') {
      return manifest.totalScreenshots;
    }
    return manifest.totals[key] || 0;
  }

  function renderFilters() {
    filtersEl.innerHTML = FILTERS.map(function (filter) {
      return (
        '<button type="button" class="chip" data-filter="' +
        filter.key +
        '" aria-pressed="' +
        (filter.key === state.status ? 'true' : 'false') +
        '">' +
        filter.label +
        '<span class="n">' +
        filterCount(filter.key) +
        '</span></button>'
      );
    }).join('');
  }

  function renderModes() {
    modeEl.innerHTML = modeButtonsHtml(state.mode);
  }

  function setStatus(status) {
    state.status = status;
    Array.prototype.forEach.call(
      filtersEl.querySelectorAll('[data-filter]'),
      function (button) {
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.filter === status)
        );
      }
    );
    applyFilters();
  }

  function applyFilters() {
    var query = state.query.trim().toLowerCase();
    var anyVisible = false;

    Array.prototype.forEach.call(
      root.querySelectorAll('.project'),
      function (section) {
        var projectCards = Array.prototype.slice.call(
          section.querySelectorAll('.card')
        );
        var visible = 0;

        projectCards.forEach(function (card) {
          var statusOk =
            state.status === 'all' || card.dataset.status === state.status;
          var queryOk =
            !query || card.dataset.id.toLowerCase().indexOf(query) !== -1;
          var show = statusOk && queryOk;
          card.hidden = !show;
          if (show) {
            visible += 1;
            anyVisible = true;
          }
        });

        section.hidden = visible === 0;
        var quietGroup = section.querySelector('.quiet-group');
        if (quietGroup) {
          quietGroup.hidden =
            quietGroup.querySelectorAll('.card:not([hidden])').length === 0;
        }
        var showing = section.querySelector('.project-showing');
        if (showing) {
          showing.textContent =
            state.status !== 'all' || query
              ? 'showing ' + visible + ' of ' + projectCards.length
              : '';
        }
      }
    );

    emptyEl.hidden = anyVisible;
  }

  function applyMode(card, mode) {
    MODES.forEach(function (item) {
      card.classList.toggle('mode-' + item.key, item.key === mode);
    });
    Array.prototype.forEach.call(
      card.querySelectorAll('.card-modes [data-mode]'),
      function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
      }
    );
  }

  function setGlobalMode(mode) {
    state.mode = mode;
    cards.forEach(function (card) {
      applyMode(card, mode);
    });
    Array.prototype.forEach.call(
      modeEl.querySelectorAll('[data-mode]'),
      function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
      }
    );
  }

  function setCardMode(card, mode) {
    applyMode(card, mode);
  }

  function hashForKey(key) {
    return (
      '#' +
      key
        .split('/')
        .map(function (part) {
          return encodeURIComponent(part);
        })
        .join('/')
    );
  }

  function keyFromHash() {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) {
      return null;
    }
    return raw
      .split('/')
      .map(function (part) {
        try {
          return decodeURIComponent(part);
        } catch (error) {
          return part;
        }
      })
      .join('/');
  }

  function selectCard(card, options) {
    options = options || {};
    if (!card) {
      return;
    }
    if (state.selected && state.selected !== card) {
      state.selected.classList.remove('selected');
    }
    state.selected = card;
    card.classList.add('selected');

    if (options.updateHash !== false) {
      var hash = hashForKey(card.dataset.key);
      if (window.location.hash !== hash) {
        try {
          window.history.replaceState(null, '', hash);
        } catch (error) {
          window.location.hash = hash;
        }
      }
    }
    if (options.scroll) {
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function toggleQuiet(card, force) {
    if (!card || !card.classList.contains('quiet')) {
      return;
    }
    var expanded =
      typeof force === 'boolean'
        ? force
        : !card.classList.contains('expanded');
    card.classList.toggle('expanded', expanded);
    var button = card.querySelector('.expand');
    if (button) {
      button.setAttribute('aria-expanded', String(expanded));
      button.textContent = expanded ? 'Collapse' : 'Compare';
    }
    selectCard(card, { updateHash: false, scroll: false });
  }

  function revealByHash() {
    var key = keyFromHash();
    if (!key) {
      return;
    }
    var card = cardByKey.get(key);
    if (!card) {
      return;
    }
    if (card.hidden) {
      state.status = 'all';
      state.query = '';
      searchEl.value = '';
      Array.prototype.forEach.call(
        filtersEl.querySelectorAll('[data-filter]'),
        function (button) {
          button.setAttribute(
            'aria-pressed',
            String(button.dataset.filter === 'all')
          );
        }
      );
      applyFilters();
    }
    if (card.classList.contains('quiet')) {
      toggleQuiet(card, true);
    }
    selectCard(card, { updateHash: false, scroll: false });
    card.classList.remove('target');
    void card.offsetWidth;
    card.classList.add('target');
    // Expanding a quiet card changes page height; wait two frames so the
    // scroll target is measured against the final layout.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        card.scrollIntoView({ block: 'center', behavior: 'auto' });
      });
    });
  }

  function move(direction) {
    var visible = cards.filter(function (card) {
      return !card.hidden;
    });
    if (!visible.length) {
      return;
    }
    var current = state.selected ? visible.indexOf(state.selected) : -1;
    var next;
    if (current === -1) {
      next = direction > 0 ? 0 : visible.length - 1;
    } else {
      next = (current + direction + visible.length) % visible.length;
    }
    var card = visible[next];
    selectCard(card, { updateHash: true, scroll: true });
    card.focus({ preventScroll: true });
  }

  renderFilters();
  renderModes();
  root.innerHTML = manifest.projects.map(projectHtml).join('');
  cards = Array.prototype.slice.call(root.querySelectorAll('.card'));
  cards.forEach(function (card) {
    cardByKey.set(card.dataset.key, card);
  });
  applyFilters();
  revealByHash();

  document.addEventListener('click', function (event) {
    var filter = event.target.closest('[data-filter]');
    if (filter) {
      setStatus(filter.dataset.filter);
      return;
    }
    var globalMode = event.target.closest('#mode-switch [data-mode]');
    if (globalMode) {
      setGlobalMode(globalMode.dataset.mode);
      return;
    }
    var cardMode = event.target.closest('.card-modes [data-mode]');
    if (cardMode) {
      var modeCard = cardMode.closest('.card');
      setCardMode(modeCard, cardMode.dataset.mode);
      selectCard(modeCard, { updateHash: true, scroll: false });
      return;
    }
    var expand = event.target.closest('.expand');
    if (expand) {
      toggleQuiet(expand.closest('.card'));
      return;
    }
    var card = event.target.closest('.card');
    if (
      card &&
      !event.target.closest('button, input, label, a, summary')
    ) {
      selectCard(card, { updateHash: true, scroll: false });
    }
  });

  root.addEventListener('input', function (event) {
    var swipe = event.target.closest('[data-swipe]');
    if (swipe) {
      var swipeFrame = swipe.closest('.stage-swipe').querySelector('.swipe-frame');
      var value = Number(swipe.value);
      swipeFrame.style.setProperty('--swipe', value + '%');
      var after = swipeFrame.querySelector('.swipe-after');
      if (after) {
        after.style.clipPath = 'inset(0 0 0 ' + value + '%)';
      }
      return;
    }
    var onion = event.target.closest('[data-onion]');
    if (onion) {
      var over = onion
        .closest('.stage-onion')
        .querySelector('.onion-over');
      if (over) {
        over.style.opacity = String(Number(onion.value) / 100);
      }
    }
  });

  searchEl.addEventListener('input', function () {
    state.query = searchEl.value;
    applyFilters();
  });

  searchEl.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      searchEl.value = '';
      state.query = '';
      applyFilters();
    }
  });

  window.addEventListener('hashchange', revealByHash);

  document.addEventListener('keydown', function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (
      event.target.closest &&
      event.target.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      return;
    }
    var key = event.key;
    if (key === 'j' || key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (key === 'k' || key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (key >= '1' && key <= '4') {
      event.preventDefault();
      setGlobalMode(MODES[Number(key) - 1].key);
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      setStatus(state.status === 'changed' ? 'all' : 'changed');
    } else if (
      key === 'Enter' &&
      state.selected &&
      state.selected.classList.contains('quiet')
    ) {
      event.preventDefault();
      toggleQuiet(state.selected);
    }
  });
})();
`;

export const renderReportHtml = manifest => {
  const before = manifest.before;
  const after = manifest.after;
  const totals = manifest.totals;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Visual diff: ${escapeHtml(before.label)} &rarr; ${escapeHtml(
      after.label
    )}</title>
    <style>${css}</style>
  </head>
  <body>
    <a class="skip-link" href="#report">Skip to report</a>
    <header class="page-header">
      <div class="header-row">
        <div class="brand">
          <h1>Visual diff</h1>
          <p class="runs" aria-label="Compared runs">
            <span class="run-pill before" title="${escapeHtml(
              labelTitle(before)
            )}">${escapeHtml(before.label)}</span>
            <span class="arrow" aria-hidden="true">&rarr;</span>
            <span class="run-pill after" title="${escapeHtml(
              labelTitle(after)
            )}">${escapeHtml(after.label)}</span>
          </p>
        </div>
        <div class="totals" aria-label="Screenshot totals">
          ${totalBadge('changed', totals.changed)}
          ${totalBadge('new', totals.new)}
          ${totalBadge('missing', totals.missing)}
          ${totalBadge('identical', totals.identical)}
        </div>
      </div>
      ${warningHtml(manifest)}
    </header>
    <main id="report">
      <div class="toolbar">
        <div class="filters" id="status-filters" role="group" aria-label="Filter by status"></div>
        <label class="search"><span class="visually-hidden">Filter by screenshot id</span><input id="search" type="search" placeholder="Filter ids..." autocomplete="off" spellcheck="false" /></label>
        <div class="mode-switch" id="mode-switch" role="group" aria-label="View mode for all cards"></div>
      </div>
      <p class="keyhint"><kbd>j</kbd>/<kbd>k</kbd> or <kbd>&darr;</kbd>/<kbd>&uarr;</kbd> move &middot; <kbd>1</kbd>&ndash;<kbd>4</kbd> switch mode &middot; <kbd>f</kbd> filter changed &middot; <kbd>Enter</kbd> expand identical</p>
      <p class="empty" id="empty" hidden>No screenshots match this filter.</p>
      <div id="projects"></div>
      <footer>Before ${escapeHtml(before.label)} &rarr; after ${escapeHtml(
        after.label
      )} &middot; ${manifest.totalScreenshots} screenshot(s) &middot; generated ${escapeHtml(
        manifest.generatedAt
      )}</footer>
    </main>
    <script type="application/json" id="manifest">${manifestScript(
      manifest
    )}</script>
    <script>${clientJs}</script>
  </body>
</html>
`;
};

/**
 * `embed.html` wraps the report in a full-viewport iframe. GitHub strips
 * inline iframes from comments, so the PR comment links here instead.
 */
export const renderEmbedHtml = manifest => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Visual diff (embedded): ${escapeHtml(
      manifest.before.label
    )} &rarr; ${escapeHtml(manifest.after.label)}</title>
    <style>
      html,
      body {
        height: 100%;
        margin: 0;
        background: #0a0f1d;
      }
      iframe {
        display: block;
        width: 100%;
        height: 100%;
        border: 0;
      }
    </style>
  </head>
  <body>
    <iframe
      src="index.html?embed=1"
      title="Visual diff report"
      loading="eager"
    ></iframe>
    <noscript><a href="index.html?embed=1">Open the visual diff report</a></noscript>
  </body>
</html>
`;
