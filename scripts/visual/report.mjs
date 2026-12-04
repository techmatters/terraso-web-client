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

// The machine-readable status key stays `missing`; the user-facing label is
// `Removed`.
const STATUS_LABELS = {
  identical: 'Identical',
  changed: 'Changed',
  new: 'New',
  missing: 'Removed',
};

const totalBadge = (status, count) =>
  `<span class="total ${status}"><span class="total-dot" aria-hidden="true"></span><b>${count}</b> ${STATUS_LABELS[status]}</span>`;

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
  color-scheme: light dark;
  --bg: #0a0f1d;
  --body-glow: #173152;
  --panel: #111a2d;
  --panel-deep: #0c1424;
  --panel-hover: #16223a;
  --card-end: #0f1729;
  --card-head-bg: rgba(255, 255, 255, 0.014);
  --line: #223252;
  --line-strong: #344b74;
  --ink: #e8eefc;
  --muted: #96a6c6;
  --faint: #6f81a5;
  --accent: #4cc9f0;
  --accent-ink: #04111d;
  --accent-soft: rgba(76, 201, 240, 0.14);
  --accent-text: #e3fbff;
  --changed: #fb7185;
  --new: #60a5fa;
  --missing: #fbbf24;
  --identical: #4ade80;
  --badge-changed-bg: rgba(251, 113, 133, 0.16);
  --badge-changed-ink: #fecdd3;
  --badge-new-bg: rgba(96, 165, 250, 0.16);
  --badge-new-ink: #bfdbfe;
  --badge-missing-bg: rgba(251, 191, 36, 0.15);
  --badge-missing-ink: #fde68a;
  --badge-identical-bg: rgba(74, 222, 128, 0.13);
  --badge-identical-ink: #bbf7d0;
  --header-bg: rgba(10, 15, 29, 0.9);
  --shadow: rgba(0, 0, 0, 0.35);
  --image-bg: #060a13;
  --checker: #151f34;
  --diff-bg: #0a0f1c;
  --tag-bg: rgba(6, 12, 22, 0.75);
  --tag-ink: #dbe7ff;
  --tag-line: rgba(255, 255, 255, 0.14);
  --card-title: #dbe7ff;
  --warning-bg: rgba(251, 191, 36, 0.09);
  --warning-ink: #fde68a;
  --warning-line: rgba(251, 191, 36, 0.35);
  --mode-hover: rgba(255, 255, 255, 0.05);
  --subtle-row: rgba(255, 255, 255, 0.02);
  --shadow-strong: 0 10px 34px rgba(0, 0, 0, 0.35);
  --radius: 14px;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}

@media (prefers-color-scheme: light) {
  :root {
    --bg: #f3f6fb;
    --body-glow: #dbeafe;
    --panel: #ffffff;
    --panel-deep: #f8fafc;
    --panel-hover: #eef3fa;
    --card-end: #f8fafc;
    --card-head-bg: rgba(15, 23, 42, 0.025);
    --line: #d5dde9;
    --line-strong: #adbcd2;
    --ink: #16233a;
    --muted: #4c5b75;
    --faint: #66758d;
    --accent: #0b63b6;
    --accent-ink: #ffffff;
    --accent-soft: rgba(11, 99, 182, 0.1);
    --accent-text: #0b4f91;
    --changed: #be123c;
    --new: #1d4ed8;
    --missing: #a16207;
    --identical: #15803d;
    --badge-changed-bg: rgba(190, 18, 60, 0.1);
    --badge-changed-ink: #9f1239;
    --badge-new-bg: rgba(29, 78, 216, 0.1);
    --badge-new-ink: #1e40af;
    --badge-missing-bg: rgba(161, 98, 7, 0.12);
    --badge-missing-ink: #854d0e;
    --badge-identical-bg: rgba(21, 128, 61, 0.1);
    --badge-identical-ink: #166534;
    --header-bg: rgba(255, 255, 255, 0.88);
    --shadow: rgba(15, 23, 42, 0.14);
    --image-bg: #ffffff;
    --checker: #e2e8f0;
    --diff-bg: #f8fafc;
    --tag-bg: rgba(255, 255, 255, 0.88);
    --tag-ink: #24344f;
    --tag-line: rgba(15, 23, 42, 0.16);
    --card-title: #1f2f4a;
    --warning-bg: rgba(161, 98, 7, 0.08);
    --warning-ink: #854d0e;
    --warning-line: rgba(161, 98, 7, 0.3);
    --mode-hover: rgba(15, 23, 42, 0.06);
    --subtle-row: rgba(15, 23, 42, 0.018);
    --shadow-strong: 0 10px 30px rgba(15, 23, 42, 0.12);
  }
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
    radial-gradient(1100px 520px at 12% -8%, var(--body-glow) 0%, transparent 62%),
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
[hidden] {
  display: none !important;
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
  color: var(--accent-ink);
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
  background: var(--header-bg);
  border-bottom: 1px solid var(--line);
  backdrop-filter: blur(14px);
}
.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 22px;
  flex-wrap: wrap;
  max-width: 1440px;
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
  color: var(--accent-text);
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
  border-top: 1px solid var(--warning-line);
  background: var(--warning-bg);
  color: var(--warning-ink);
  font-size: 12.5px;
  text-align: center;
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ main */
main {
  max-width: 1440px;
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
.filters {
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
  background: var(--accent-soft);
  color: var(--accent-text);
}
.chip .n {
  color: var(--faint);
  font-variant-numeric: tabular-nums;
  font-size: 11.5px;
}
.chip[aria-pressed="true"] .n {
  color: var(--accent);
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
.tree-toggle {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--muted);
  font-size: 12.5px;
}
.tree-toggle:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}
.keyhint {
  margin: 0 0 18px;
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

/* --------------------------------------------------------------- layout */
.report-layout {
  display: block;
}
.content {
  min-width: 0;
}
.sidebar {
  display: none;
  min-width: 0;
  margin: 0 0 16px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
  overflow-wrap: anywhere;
}
.sidebar.open {
  display: block;
}
.tree-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 8px;
  padding: 0 4px 8px;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.tree-title .n {
  padding: 0 6px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--faint);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}
.tree-project,
.tree-group {
  margin: 2px 0;
}
.tree-project > summary,
.tree-group > summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 5px;
  border-radius: 6px;
  list-style: none;
  cursor: pointer;
}
.tree-project > summary::-webkit-details-marker,
.tree-group > summary::-webkit-details-marker {
  display: none;
}
.tree-project > summary:hover,
.tree-group > summary:hover {
  background: var(--panel-hover);
}
.twist {
  flex: none;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid var(--faint);
  border-bottom: 1.5px solid var(--faint);
  transform: rotate(-45deg);
  transition: transform 0.12s ease;
}
details[open] > summary > .twist {
  transform: rotate(45deg);
}
.tree-project > summary .tree-name {
  color: var(--ink);
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.tree-group > summary .tree-name {
  min-width: 0;
  color: var(--ink);
  font-family: var(--mono);
  font-size: 11.5px;
  overflow-wrap: anywhere;
}
.tree-count {
  margin-left: auto;
  padding: 0 5px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--faint);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.tree-states {
  margin: 0 0 4px 8px;
  padding-left: 8px;
  border-left: 1px solid var(--line);
}
.tree-state {
  display: block;
  padding: 3px 6px;
  border-radius: 5px;
  color: var(--muted);
  font-family: var(--mono);
  font-size: 10.5px;
  line-height: 1.4;
  text-decoration: none;
  overflow-wrap: anywhere;
}
.tree-state:hover {
  color: var(--ink);
  background: var(--panel-hover);
}
.tree-state.active {
  color: var(--accent-text);
  background: var(--accent-soft);
  box-shadow: inset 2px 0 0 var(--accent);
}
.tree-empty {
  margin: 6px 4px;
  color: var(--faint);
  font-size: 11.5px;
}

/* --------------------------------------------------------------- sections */
.status-section {
  margin: 0 0 18px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--panel);
  overflow: hidden;
}
.section-heading {
  margin: 0;
}
.section-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 11px 14px;
  border: 0;
  border-bottom: 1px solid transparent;
  background: var(--panel-deep);
  color: var(--ink);
  text-align: left;
}
.section-toggle:hover {
  background: var(--panel-hover);
}
.section-toggle[aria-expanded="true"] {
  border-bottom-color: var(--line);
}
.status-section[data-status="changed"] .section-toggle {
  box-shadow: inset 3px 0 0 var(--changed);
}
.status-section[data-status="identical"] .section-toggle {
  box-shadow: inset 3px 0 0 var(--identical);
}
.status-section[data-status="new"] .section-toggle {
  box-shadow: inset 3px 0 0 var(--new);
}
.status-section[data-status="missing"] .section-toggle {
  box-shadow: inset 3px 0 0 var(--missing);
}
.chevron {
  flex: none;
  width: 8px;
  height: 8px;
  border-right: 2px solid var(--faint);
  border-bottom: 2px solid var(--faint);
  transform: rotate(-45deg);
  transition: transform 0.14s ease;
}
.section-toggle[aria-expanded="true"] .chevron {
  transform: rotate(45deg);
}
.section-label {
  font-size: 14px;
  font-weight: 650;
  letter-spacing: 0.01em;
}
.section-count {
  padding: 0 7px;
  border: 1px solid var(--line);
  border-radius: 999px;
  color: var(--faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.section-body {
  padding: 12px;
}
.section-body .card:last-child {
  margin-bottom: 0;
}

/* ----------------------------------------------------------------- cards */
.card {
  margin: 0 0 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: linear-gradient(180deg, var(--panel) 0%, var(--card-end) 100%);
  overflow: hidden;
  scroll-margin-top: 120px;
  transition: border-color 0.14s ease, box-shadow 0.14s ease;
}
.card:hover {
  border-color: var(--line-strong);
}
.card.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), var(--shadow-strong);
}
.card.target {
  animation: target-pulse 1.5s ease-out 1;
}
@keyframes target-pulse {
  0% {
    box-shadow: 0 0 0 2px var(--accent), 0 0 0 8px var(--accent-soft);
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
  background: var(--card-head-bg);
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
  color: var(--card-title);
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
  background: var(--badge-changed-bg);
  color: var(--badge-changed-ink);
}
.badge.new {
  background: var(--badge-new-bg);
  color: var(--badge-new-ink);
}
.badge.missing {
  background: var(--badge-missing-bg);
  color: var(--badge-missing-ink);
}
.badge.identical {
  background: var(--badge-identical-bg);
  color: var(--badge-identical-ink);
}
.project-badge {
  flex: none;
  padding: 1px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--faint);
  font-size: 9.5px;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}
.pixel-note {
  color: var(--muted);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.card-modes {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
  margin-left: auto;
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
  background: var(--mode-hover);
}
.mode-btn[aria-pressed="true"] {
  background: var(--line);
  color: var(--ink);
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
.card.mode-slider .stage-slider,
.card.mode-diff .stage-diff,
.card.mode-fade .stage-fade {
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
  background: var(--image-bg);
}
.shot img {
  display: block;
  width: 100%;
  height: auto;
  max-height: clamp(200px, 52vw, 560px);
  object-fit: contain;
  background: var(--image-bg);
}
.shot figcaption {
  padding: 5px 8px;
  border-top: 1px solid var(--line);
  background: var(--subtle-row);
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
.slider-frame,
.fade-frame {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: var(--image-bg);
}
.slider-frame {
  touch-action: pan-y;
  user-select: none;
}
.slider-after,
.slider-before,
.fade-before,
.fade-after {
  display: block;
  width: 100%;
  height: auto;
  max-height: clamp(200px, 52vw, 560px);
  object-fit: contain;
  background: var(--image-bg);
}
.slider-before,
.fade-after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-height: none;
  object-fit: contain;
  pointer-events: none;
}
.slider-divider {
  position: absolute;
  top: 0;
  bottom: 0;
  left: var(--split, 50%);
  z-index: 2;
  width: 2px;
  margin-left: -1px;
  background: var(--accent);
  box-shadow: 0 0 12px var(--accent);
  pointer-events: none;
}
.slider-handle {
  position: absolute;
  top: 50%;
  left: var(--split, 50%);
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  margin: -17px 0 0 -17px;
  border: 2px solid var(--accent-ink);
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 2px 12px var(--shadow);
  cursor: ew-resize;
  touch-action: none;
}
.slider-handle::before {
  width: 8px;
  height: 8px;
  content: "";
  border-right: 2px solid var(--accent-ink);
  border-left: 2px solid var(--accent-ink);
}
.slider-handle:focus-visible {
  outline: none;
  box-shadow:
    0 0 0 4px var(--accent-soft),
    0 0 0 2px var(--accent),
    0 2px 12px var(--shadow);
}
.slider-frame.dragging {
  cursor: ew-resize;
}
.fade-value {
  position: absolute;
  top: 8px;
  left: 50%;
  z-index: 2;
  padding: 2px 8px;
  transform: translateX(-50%);
  border: 1px solid var(--tag-line);
  border-radius: 999px;
  background: var(--tag-bg);
  color: var(--tag-ink);
  font-size: 10px;
  letter-spacing: 0.06em;
  pointer-events: none;
}
.overlay-tag {
  position: absolute;
  top: 8px;
  z-index: 2;
  padding: 2px 7px;
  border: 1px solid var(--tag-line);
  border-radius: 5px;
  background: var(--tag-bg);
  color: var(--tag-ink);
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
.diff-frame {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 9px;
  background-color: var(--diff-bg);
  background-image:
    linear-gradient(45deg, var(--checker) 25%, transparent 25%),
    linear-gradient(-45deg, var(--checker) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, var(--checker) 75%),
    linear-gradient(-45deg, transparent 75%, var(--checker) 75%);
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

/* --------------------------------------------------------------- embed */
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
.embed .report-layout {
  margin-top: 4px;
}
.embed .card {
  margin-bottom: 12px;
}
.embed .stage {
  padding: 8px;
}
.embed .shot img,
.embed .slider-after,
.embed .slider-before,
.embed .fade-before,
.embed .fade-after,
.embed .diff-frame img {
  max-height: clamp(180px, 46vw, 500px);
}

@media (min-width: 1000px) {
  .report-layout {
    display: grid;
    grid-template-columns: 232px minmax(0, 1fr);
    gap: 22px;
    align-items: start;
  }
  .sidebar {
    display: block;
    position: sticky;
    top: 86px;
    max-height: calc(100vh - 102px);
    margin: 0;
    overflow: auto;
  }
  .embed .sidebar {
    top: 12px;
    max-height: calc(100vh - 24px);
  }
  .tree-toggle {
    display: none;
  }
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
}

@media (max-width: 999px) {
  .tree-toggle {
    display: inline-flex;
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
  .chevron,
  .twist {
    transition: none;
  }
}
`;

const clientJs = String.raw`
(function () {
  'use strict';

  var manifest = JSON.parse(document.getElementById('manifest').textContent);
  var MODES = [
    { key: 'side', label: 'Side-by-side' },
    { key: 'slider', label: 'Slider' },
    { key: 'diff', label: 'Pixel Diff' },
    { key: 'fade', label: 'Fade' }
  ];
  var FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'changed', label: 'Changed' },
    { key: 'new', label: 'New' },
    { key: 'missing', label: 'Removed' },
    { key: 'identical', label: 'Identical' }
  ];
  var STATUS_LABELS = {
    changed: 'Changed',
    identical: 'Identical',
    new: 'New',
    missing: 'Removed'
  };
  var STATUS_ORDER = ['changed', 'identical', 'new', 'missing'];
  var DEFAULT_EXPANDED = { changed: true, missing: true };
  var PROJECT_ORDER = manifest.projects.map(function (project) {
    return project.name;
  });

  var state = { status: 'all', query: '', selected: null };
  var cards = [];
  var cardByKey = new Map();
  var treeLinkByKey = new Map();
  var activeDrag = null;
  var uid = 0;

  var sectionsEl = document.getElementById('sections');
  var treeEl = document.getElementById('tree');
  var treeEmptyEl = document.getElementById('tree-empty');
  var treeToggle = document.getElementById('tree-toggle');
  var sidebarEl = document.getElementById('tree-panel');
  var filtersEl = document.getElementById('status-filters');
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

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function projectRank(name) {
    var index = PROJECT_ORDER.indexOf(name);
    return index === -1 ? PROJECT_ORDER.length : index;
  }

  function modeButtonHtml(mode, index, active) {
    return (
      '<button type="button" class="mode-btn" data-mode="' +
      mode.key +
      '" aria-pressed="' +
      (active ? 'true' : 'false') +
      '" title="' +
      esc(mode.label + ' (key ' + (index + 1) + ')') +
      '">' +
      esc(mode.label) +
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

  function sliderHtml(entry, project) {
    if (!entry.before || !entry.after) {
      return placeholderHtml(
        'Slider',
        'Needs both a before and an after image.'
      );
    }
    var key = project + '/' + entry.id;
    return (
      '<div class="slider-frame" style="--split: 50%">' +
      '<img class="slider-after"' +
      sizeAttrs(entry.widthB, entry.heightB) +
      ' src="' +
      esc(entry.after) +
      '" alt="' +
      esc('After: ' + key) +
      '" style="clip-path: inset(0 0 0 50%)">' +
      '<img class="slider-before"' +
      sizeAttrs(entry.widthA, entry.heightA) +
      ' src="' +
      esc(entry.before) +
      '" alt="' +
      esc('Before: ' + key) +
      '" style="clip-path: inset(0 50% 0 0)">' +
      '<span class="overlay-tag before">before</span>' +
      '<span class="overlay-tag after">after</span>' +
      '<span class="slider-divider" aria-hidden="true"></span>' +
      '<div class="slider-handle" role="slider" tabindex="0" aria-label="' +
      esc('Split position for ' + key) +
      '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="50%"></div>' +
      '</div>'
    );
  }

  function diffHtml(entry, project) {
    if (!entry.diff) {
      return placeholderHtml(
        'Pixel Diff',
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

  function fadeHtml(entry, project) {
    if (!entry.before || !entry.after) {
      return placeholderHtml('Fade', 'Needs both a before and an after image.');
    }
    var key = project + '/' + entry.id;
    return (
      '<div class="fade-frame">' +
      '<img class="fade-before"' +
      sizeAttrs(entry.widthA, entry.heightA) +
      ' src="' +
      esc(entry.before) +
      '" alt="' +
      esc('Before: ' + key) +
      '">' +
      '<img class="fade-after"' +
      sizeAttrs(entry.widthB, entry.heightB) +
      ' src="' +
      esc(entry.after) +
      '" alt="' +
      esc('After: ' + key) +
      '" style="opacity: 0.5">' +
      '<span class="overlay-tag before">before</span>' +
      '<span class="overlay-tag after">after</span>' +
      '<span class="fade-value" data-fade-value>50%</span>' +
      '</div>'
    );
  }

  function entryHtml(project, entry) {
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

    var head =
      '<div class="card-head">' +
      '<div class="card-title"><span class="status-dot" aria-hidden="true"></span>' +
      '<h3 id="title-' +
      localUid +
      '">' +
      esc(entry.id) +
      '</h3><span class="badge ' +
      entry.status +
      '">' +
      STATUS_LABELS[entry.status] +
      '</span><span class="project-badge">' +
      esc(project) +
      '</span><span class="pixel-note">' +
      esc(pixel) +
      '</span></div>' +
      '<div class="card-modes" role="group" aria-label="' +
      esc('View mode for ' + key) +
      '">' +
      modeButtonsHtml('side') +
      '</div>' +
      '</div>';

    var body =
      '<div class="card-body">' +
      '<div class="stage stage-side" data-pane="side">' +
      shotHtml('before', entry, project) +
      shotHtml('after', entry, project) +
      '</div>' +
      '<div class="stage stage-slider" data-pane="slider">' +
      sliderHtml(entry, project) +
      '</div>' +
      '<div class="stage stage-diff" data-pane="diff">' +
      diffHtml(entry, project) +
      '</div>' +
      '<div class="stage stage-fade" data-pane="fade">' +
      fadeHtml(entry, project) +
      '</div>' +
      '</div>';

    return (
      '<article class="card mode-side" id="card-' +
      localUid +
      '" data-key="' +
      esc(key) +
      '" data-project="' +
      esc(project) +
      '" data-id="' +
      esc(entry.id) +
      '" data-status="' +
      entry.status +
      '" data-mode="side" data-split="50" data-fade="50" tabindex="-1" aria-labelledby="title-' +
      localUid +
      '">' +
      head +
      body +
      '</article>'
    );
  }

  function sectionHtml(status, rows) {
    var label = STATUS_LABELS[status];
    var bodyId = 'status-body-' + status;
    var expanded = DEFAULT_EXPANDED[status] === true;
    var cardsHtml = rows
      .map(function (row) {
        return entryHtml(row.project, row.entry);
      })
      .join('');
    return (
      '<section class="status-section" data-status="' +
      status +
      '" aria-labelledby="status-label-' +
      status +
      '"' +
      (rows.length ? '' : ' hidden') +
      '><h2 class="section-heading"><button type="button" class="section-toggle" data-section="' +
      status +
      '" aria-expanded="' +
      (expanded ? 'true' : 'false') +
      '" aria-controls="' +
      bodyId +
      '"><span class="chevron" aria-hidden="true"></span><span class="section-label" id="status-label-' +
      status +
      '">' +
      label +
      '</span><span class="section-count">' +
      rows.length +
      '</span></button></h2><div class="section-body" id="' +
      bodyId +
      '"' +
      (expanded ? '' : ' hidden') +
      '>' +
      cardsHtml +
      '</div></section>'
    );
  }

  function projectHtml(project) {
    var groups = new Map();
    project.entries.forEach(function (entry) {
      var slash = entry.id.indexOf('/');
      var group = slash === -1 ? entry.id : entry.id.slice(0, slash);
      var stateName = slash === -1 ? entry.id : entry.id.slice(slash + 1);
      if (!groups.has(group)) {
        groups.set(group, []);
      }
      groups.get(group).push({ entry: entry, stateName: stateName });
    });

    var groupHtml = Array.from(groups.entries())
      .map(function (item) {
        var group = item[0];
        var states = item[1];
        var links = states
          .map(function (state) {
            var key = project.name + '/' + state.entry.id;
            return (
              '<a class="tree-state" href="' +
              esc(hashForKey(key)) +
              '" data-tree-key="' +
              esc(key) +
              '" title="' +
              esc(key) +
              '">' +
              esc(state.entry.id) +
              '</a>'
            );
          })
          .join('');
        return (
          '<details class="tree-group" open><summary><span class="twist" aria-hidden="true"></span><span class="tree-name">' +
          esc(group) +
          '</span><span class="tree-count">' +
          states.length +
          '</span></summary><div class="tree-states">' +
          links +
          '</div></details>'
        );
      })
      .join('');

    return (
      '<details class="tree-project" open><summary><span class="twist" aria-hidden="true"></span><span class="tree-name">' +
      esc(project.name) +
      '</span><span class="tree-count">' +
      project.entries.length +
      '</span></summary>' +
      groupHtml +
      '</details>'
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

  function renderSections() {
    var byStatus = {
      identical: [],
      changed: [],
      new: [],
      missing: []
    };
    manifest.projects.forEach(function (project) {
      project.entries.forEach(function (entry) {
        if (byStatus[entry.status]) {
          byStatus[entry.status].push({ project: project.name, entry: entry });
        }
      });
    });

    sectionsEl.innerHTML = STATUS_ORDER.map(function (status) {
      var rows = byStatus[status].sort(function (first, second) {
        var difference =
          projectRank(first.project) - projectRank(second.project);
        return difference !== 0
          ? difference
          : first.entry.id.localeCompare(second.entry.id);
      });
      return sectionHtml(status, rows);
    }).join('');
  }

  function renderTree() {
    treeEl.innerHTML = manifest.projects.map(projectHtml).join('');
    treeEmptyEl.hidden = manifest.projects.length > 0;
    Array.prototype.forEach.call(
      treeEl.querySelectorAll('[data-tree-key]'),
      function (link) {
        treeLinkByKey.set(link.dataset.treeKey, link);
      }
    );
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

  function updateTreeActive() {
    treeLinkByKey.forEach(function (link, key) {
      var active = state.selected && state.selected.dataset.key === key;
      link.classList.toggle('active', Boolean(active));
      if (active) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function clearSelection() {
    if (state.selected) {
      state.selected.classList.remove('selected');
    }
    state.selected = null;
    updateTreeActive();
  }

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function scrollCardIntoView(card, behavior) {
    card.scrollIntoView({
      block: 'center',
      behavior: behavior || (prefersReducedMotion() ? 'auto' : 'smooth')
    });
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
    updateTreeActive();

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
      scrollCardIntoView(card);
    }
  }

  function applyMode(card, mode) {
    MODES.forEach(function (item) {
      card.classList.toggle('mode-' + item.key, item.key === mode);
    });
    card.dataset.mode = mode;
    Array.prototype.forEach.call(
      card.querySelectorAll('.card-modes [data-mode]'),
      function (button) {
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.mode === mode)
        );
      }
    );
  }

  function setSplit(card, raw) {
    var value = clamp(Math.round(raw), 0, 100);
    card.dataset.split = String(value);
    var frame = card.querySelector('.slider-frame');
    if (!frame) {
      return;
    }
    frame.style.setProperty('--split', value + '%');
    var before = frame.querySelector('.slider-before');
    var after = frame.querySelector('.slider-after');
    if (before) {
      before.style.clipPath = 'inset(0 ' + (100 - value) + '% 0 0)';
    }
    if (after) {
      after.style.clipPath = 'inset(0 0 0 ' + value + '%)';
    }
    var handle = frame.querySelector('.slider-handle');
    if (handle) {
      handle.setAttribute('aria-valuenow', String(value));
      handle.setAttribute('aria-valuetext', value + '%');
    }
  }

  function setFade(card, raw) {
    var value = clamp(Math.round(raw), 0, 100);
    card.dataset.fade = String(value);
    var over = card.querySelector('.fade-after');
    if (over) {
      over.style.opacity = String(value / 100);
    }
    var label = card.querySelector('[data-fade-value]');
    if (label) {
      label.textContent = value + '%';
    }
  }

  function sliderValueFromEvent(frame, event) {
    var rect = frame.getBoundingClientRect();
    if (!rect.width) {
      return 50;
    }
    return ((event.clientX - rect.left) / rect.width) * 100;
  }

  function setupSlider(frame, card) {
    frame.addEventListener('pointerdown', function (event) {
      if (!card.classList.contains('mode-slider')) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      event.preventDefault();
      selectCard(card, { updateHash: true, scroll: false });
      var handle = event.target.closest('.slider-handle');
      if (handle) {
        handle.focus({ preventScroll: true });
      }
      try {
        frame.setPointerCapture(event.pointerId);
      } catch (error) {
        /* pointer capture is best-effort */
      }
      activeDrag = {
        frame: frame,
        card: card,
        pointerId: event.pointerId
      };
      frame.classList.add('dragging');
      setSplit(card, sliderValueFromEvent(frame, event));
    });

    frame.addEventListener('pointermove', function (event) {
      if (
        !activeDrag ||
        activeDrag.frame !== frame ||
        activeDrag.pointerId !== event.pointerId
      ) {
        return;
      }
      event.preventDefault();
      setSplit(card, sliderValueFromEvent(frame, event));
    });

    function endDrag(event) {
      if (
        !activeDrag ||
        activeDrag.frame !== frame ||
        activeDrag.pointerId !== event.pointerId
      ) {
        return;
      }
      activeDrag = null;
      frame.classList.remove('dragging');
      try {
        if (frame.hasPointerCapture(event.pointerId)) {
          frame.releasePointerCapture(event.pointerId);
        }
      } catch (error) {
        /* already released */
      }
    }

    frame.addEventListener('pointerup', endDrag);
    frame.addEventListener('pointercancel', endDrag);
    frame.addEventListener('lostpointercapture', function () {
      if (activeDrag && activeDrag.frame === frame) {
        activeDrag = null;
        frame.classList.remove('dragging');
      }
    });

    var handle = frame.querySelector('.slider-handle');
    if (handle) {
      handle.addEventListener('keydown', function (event) {
        var step = event.shiftKey ? 10 : 5;
        var value = Number(card.dataset.split);
        var handled = true;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
          value -= step;
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
          value += step;
        } else if (event.key === 'Home') {
          value = 0;
        } else if (event.key === 'End') {
          value = 100;
        } else {
          handled = false;
        }
        if (handled) {
          event.preventDefault();
          event.stopPropagation();
          setSplit(card, value);
          selectCard(card, { updateHash: true, scroll: false });
        }
      });
    }
  }

  function setupCards() {
    cards.forEach(function (card) {
      Array.prototype.forEach.call(
        card.querySelectorAll('.slider-frame'),
        function (frame) {
          setupSlider(frame, card);
        }
      );
    });
  }

  function isCardVisible(card) {
    return !card.hidden && !card.closest('[hidden]');
  }

  function updateTreeVisibility() {
    var visible = 0;
    treeLinkByKey.forEach(function (link, key) {
      var card = cardByKey.get(key);
      var show = Boolean(card && card.dataset.filterVisible === '1');
      link.hidden = !show;
      if (show) {
        visible += 1;
      }
    });
    Array.prototype.forEach.call(
      treeEl.querySelectorAll('.tree-group'),
      function (group) {
        group.hidden =
          group.querySelectorAll('.tree-state:not([hidden])').length === 0;
      }
    );
    Array.prototype.forEach.call(
      treeEl.querySelectorAll('.tree-project'),
      function (project) {
        var groups = Array.prototype.slice.call(
          project.querySelectorAll('.tree-group')
        );
        project.hidden =
          groups.length > 0 &&
          groups.every(function (group) {
            return group.hidden;
          });
      }
    );
    treeEmptyEl.hidden = visible > 0;
  }

  function applyFilters() {
    var query = state.query.trim().toLowerCase();
    var anyVisible = false;

    Array.prototype.forEach.call(
      sectionsEl.querySelectorAll('.status-section'),
      function (section) {
        var sectionCards = Array.prototype.slice.call(
          section.querySelectorAll('.card')
        );
        var visible = 0;

        sectionCards.forEach(function (card) {
          var statusOk =
            state.status === 'all' || card.dataset.status === state.status;
          var queryOk =
            !query || card.dataset.id.toLowerCase().indexOf(query) !== -1;
          var show = statusOk && queryOk;
          card.hidden = !show;
          card.dataset.filterVisible = show ? '1' : '0';
          if (show) {
            visible += 1;
            anyVisible = true;
          }
        });

        section.hidden = visible === 0;
      }
    );

    if (state.selected && state.selected.hidden) {
      clearSelection();
    }
    updateTreeVisibility();
    emptyEl.hidden = anyVisible;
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

  function resetFilters() {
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

  function expandSectionFor(card) {
    var section = card.closest('.status-section');
    if (!section) {
      return;
    }
    section.hidden = false;
    var body = section.querySelector('.section-body');
    var toggle = section.querySelector('.section-toggle');
    if (body) {
      body.hidden = false;
    }
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'true');
    }
  }

  function toggleSection(button) {
    var expanded = button.getAttribute('aria-expanded') === 'true';
    var body = document.getElementById(button.getAttribute('aria-controls'));
    button.setAttribute('aria-expanded', String(!expanded));
    if (body) {
      body.hidden = expanded;
    }
  }

  function revealByKey(key) {
    if (!key) {
      return;
    }
    var card = cardByKey.get(key);
    if (!card) {
      return;
    }
    if (card.hidden) {
      resetFilters();
    }
    expandSectionFor(card);
    selectCard(card, { updateHash: true, scroll: false });
    card.classList.remove('target');
    void card.offsetWidth;
    card.classList.add('target');
    // Expanding a section changes page height; wait two frames so the scroll
    // target is measured against the final layout.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        scrollCardIntoView(card, 'auto');
      });
    });
  }

  function revealByHash() {
    var key = keyFromHash();
    if (key) {
      revealByKey(key);
    }
  }

  function move(direction) {
    var visible = cards.filter(isCardVisible);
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
  renderSections();
  renderTree();
  cards = Array.prototype.slice.call(
    sectionsEl.querySelectorAll('.card')
  );
  cards.forEach(function (card) {
    cardByKey.set(card.dataset.key, card);
  });
  setupCards();
  applyFilters();
  revealByHash();

  document.addEventListener('click', function (event) {
    var filter = event.target.closest('[data-filter]');
    if (filter) {
      setStatus(filter.dataset.filter);
      return;
    }
    var sectionToggle = event.target.closest('.section-toggle');
    if (sectionToggle) {
      toggleSection(sectionToggle);
      return;
    }
    var treeLink = event.target.closest('[data-tree-key]');
    if (treeLink) {
      event.preventDefault();
      revealByKey(treeLink.dataset.treeKey);
      if (window.matchMedia('(max-width: 999px)').matches) {
        sidebarEl.classList.remove('open');
        treeToggle.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    var cardMode = event.target.closest('.card-modes [data-mode]');
    if (cardMode) {
      var modeCard = cardMode.closest('.card');
      applyMode(modeCard, cardMode.dataset.mode);
      selectCard(modeCard, { updateHash: true, scroll: false });
      return;
    }
    var card = event.target.closest('.card');
    if (
      card &&
      !event.target.closest(
        'button, input, label, a, summary, .slider-handle'
      )
    ) {
      selectCard(card, { updateHash: true, scroll: false });
    }
  });

  treeToggle.addEventListener('click', function () {
    var open = sidebarEl.classList.toggle('open');
    treeToggle.setAttribute('aria-expanded', String(open));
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
      event.target.closest(
        'input, textarea, select, [contenteditable="true"]'
      )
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
      if (state.selected) {
        event.preventDefault();
        applyMode(state.selected, MODES[Number(key) - 1].key);
      }
    } else if (key === 'h' || key === 'H' || key === 'l' || key === 'L') {
      var selected = state.selected;
      if (
        selected &&
        (selected.classList.contains('mode-slider') ||
          selected.classList.contains('mode-fade'))
      ) {
        event.preventDefault();
        var delta = key.toLowerCase() === 'l' ? 5 : -5;
        if (selected.classList.contains('mode-slider')) {
          setSplit(selected, Number(selected.dataset.split) + delta);
        } else {
          setFade(selected, Number(selected.dataset.fade) + delta);
        }
      }
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      setStatus(state.status === 'changed' ? 'all' : 'changed');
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
        <button type="button" class="tree-toggle" id="tree-toggle" aria-expanded="false" aria-controls="tree-panel">Contents</button>
      </div>
      <p class="keyhint"><kbd>j</kbd>/<kbd>k</kbd> or <kbd>&darr;</kbd>/<kbd>&uarr;</kbd> select &middot; <kbd>1</kbd>&ndash;<kbd>4</kbd> mode for selected &middot; <kbd>h</kbd>/<kbd>l</kbd> adjust slider or fade &middot; <kbd>f</kbd> filter changed</p>
      <div class="report-layout">
        <aside class="sidebar" id="tree-panel" aria-label="Screenshot tree">
          <div class="tree-title"><span>Contents</span><span class="n">${manifest.totalScreenshots}</span></div>
          <div id="tree"></div>
          <p class="tree-empty" id="tree-empty" hidden>No screenshots match this filter.</p>
        </aside>
        <div class="content">
          <p class="empty" id="empty" hidden>No screenshots match this filter.</p>
          <div id="sections"></div>
        </div>
      </div>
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
      :root {
        color-scheme: light dark;
      }
      html,
      body {
        height: 100%;
        margin: 0;
        background: #0a0f1d;
      }
      @media (prefers-color-scheme: light) {
        html,
        body {
          background: #f3f6fb;
        }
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
