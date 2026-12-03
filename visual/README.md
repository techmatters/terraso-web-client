# Visual regression (phase 0 spike)

Screenshot-based visual testing for the Terraso web client, built on Playwright with a
standalone "gallery" page that mounts individual React stories. This directory is a
**spike**: it proves the spine end-to-end with one map-heavy story and proves determinism
(two runs of the same commit produce byte-identical PNGs). It is not the full suite.

```
visual/
├── index.html                 # gallery shell (no Google Fonts, no network)
├── main.ts                    # entry: loads src/config.ts, then the gallery
├── gallery.tsx                # window.mount({ story, props }) / window.unmount()
├── fixtures/
│   ├── api.ts                 # stub for terraso-client-shared/terrasoApi/api
│   ├── mapbox.ts              # network interception + localhost guard (Playwright fixture)
│   ├── mount.ts               # `mount` fixture (navigates the gallery, calls window.mount)
│   ├── index.ts               # merged test/expect exports
│   └── map/glyphs-0-255.pbf   # committed glyph range (see "Assets")
├── public/map/                # offline basemap, generated + committed
│   ├── style.json
│   ├── land.geojson
│   ├── graticule-5.geojson
│   └── graticule-30.geojson
├── stories/spike.story.tsx    # story `spike/Map`
├── store.ts                   # store key + directory layout (Node side)
├── shot.ts                    # shot(page, id) -> PNG + index entry
├── globalTeardown.ts          # merges per-worker index fragments
└── README.md
```

Supporting files outside this directory:

| File                                    | Purpose                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| `vite.visual.config.ts`                 | Vite build for the gallery (`root: visual`, outDir `build-visual`) |
| `.env.visual`                           | `REACT_APP_MAPBOX_ACCESS_TOKEN=pk.visual-test-dummy`               |
| `playwright.visual.config.ts`           | Playwright project, viewport, swiftshader args, web server         |
| `tests/visual/spike.spec.ts`            | The phase 0 test                                                   |
| `scripts/visual/build-map-fixtures.mjs` | Regenerates `visual/public/map/*` and the glyph PBF                |
| `scripts/visual/compare.mjs`            | Compares two stores, emits `report/index.html`                     |

## Commands

```bash
# One-time / after changing src/gis or the story
npm run visual:fixtures     # regenerate map fixtures (needs network only for glyphs, once)

# Run the suite (builds the gallery, starts `vite preview` on :4173)
VISUAL_RUN=1 npx playwright test --config playwright.visual.config.ts
VISUAL_RUN=2 npx playwright test --config playwright.visual.config.ts

# Compare two runs (exit 0 only when every screenshot is identical)
npm run visual:compare -- .screenshots/<key>-run1 .screenshots/<key>-run2
```

`VISUAL_RUN` is optional; without it both runs land in the same store directory and
overwrite each other, which is fine for iteration but useless for comparison.

### Store layout

```
.screenshots/<key>/<project>/<story id>.png
.screenshots/<key>/<project>/index.json
```

`<key>` is `git rev-parse HEAD`, plus `-dirty` when the working tree has changes, plus
`-run<N>` when `VISUAL_RUN` is set. `.screenshots/`, `build-visual/` and `report/` are
gitignored. The phase 0 acceptance runs produced:

```
.screenshots/17bf00b71c39644d83e809de9c72c0abf044f0cf-run1/desktop/spike/Map.png
.screenshots/17bf00b71c39644d83e809de9c72c0abf044f0cf-run2/desktop/spike/Map.png
```

`index.json` is written by `globalTeardown` from per-worker `index.<workerIndex>.json`
fragments, so `fullyParallel` runs never race on a single file.

### Report

`npm run visual:compare -- <a> <b>` writes `report/index.html` (override with `--out`)
plus `report/diffs/<id>.png`. It is a static page with the manifest inlined as
`<script type="application/json">` and images referenced relatively, so it opens directly
from `file://`. Identical files never get decoded: sha256 equality is checked first, then
`pixelmatch` is only used to produce the diff image.

## Stories and readiness

A story is any named export in `visual/stories/*.story.tsx`; its id is
`<file-base>/<ExportName>` (`visual/stories/spike.story.tsx` → `spike/Map`).

```ts
await mount('spike/Map', {
  /* props */
});
await shot(page, 'spike/Map');
```

`window.mount({ story, props })` rejects on an unknown story id or on a render error
(React error boundary + `window.onerror` / `unhandledrejection`).

A story is responsible for signalling that it is ready:

```ts
document.documentElement.dataset.visualReady = 'true';
```

`shot()` waits for `[data-visual-ready]`, then `document.fonts.ready`, then two animation
frames, then screenshots with `{ animations: 'disabled', caret: 'hide' }`.

The spike story does this in a `<MapReady>` child of `<Map>`: it listens for mapbox
`idle`, requires its own layers to exist (`getLayer`), and only then (after
`document.fonts.ready`) sets the flag.

## Network policy

`visual/fixtures/mapbox.ts` routes the whole browser context, before any page exists:

| Pattern                        | Behaviour                                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `**/*` (guard)                 | Anything whose origin is not `http://localhost:4173` is aborted and logged as `[visual] BLOCKED non-local request: <url>`. `data:`/`blob:`/`about:` are allowed. |
| `https://api.mapbox.com/**`    | `/styles/v1/...` is fulfilled with `visual/public/map/style.json`; everything else is aborted.                                                                   |
| `https://events.mapbox.com/**` | aborted.                                                                                                                                                         |
| `**/map/glyphs/**`             | fulfilled with `visual/fixtures/map/glyphs-0-255.pbf` (`application/x-protobuf`).                                                                                |

Playwright resolves routes last-registered-first, so the guard is registered first and the
specific routes win.

The test asserts `blockedRequests` is empty, so an accidental external request fails the
test _and_ prints the URL. In phase 0 this is never hit: the style is a local file, the
glyphs are local, and plausible pageviews are disabled (see below).

## Assets

| Asset                           | Source                                                                                                          | Why                                                                                                                                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `land.geojson`                  | `world-atlas@3` `land-110m.json` (TopoJSON) converted with `topojson-client`, coordinates rounded to 4 decimals | Small, well-known, no runtime download. Regenerated by `npm run visual:fixtures`.                                                                                                                                                           |
| `graticule-5/30.geojson`        | generated procedurally                                                                                          | Cheap geographic texture that makes map translations obvious in diffs without any tiles.                                                                                                                                                    |
| `style.json`                    | hand-written, served from `visual/public/map/`                                                                  | Version 8, `/map/glyphs/{fontstack}/{range}.pbf`, zoom-interpolated 5° graticule opacity (0 at z3 → 0.35 at z6).                                                                                                                            |
| `fixtures/map/glyphs-0-255.pbf` | `https://demotiles.maplibre.org/font/Noto%20Sans%20Regular/0-255.pbf` (76 KB)                                   | The documented `Open Sans Regular` path on demotiles 404s; `Noto Sans Regular` is served and is a real Latin range PBF, so symbol layers/text shaping are genuinely exercised. The style's `text-font` is `["Noto Sans Regular"]` to match. |
| Fonts (UI)                      | `@fontsource/lato` 400 + 700, imported in `visual/gallery.tsx`                                                  | Lato ships no 500 weight, so 400/700 are the ones imported (the app CSS also asks for 500 — the browser synthesizes/falls back, deterministically).                                                                                         |
| Fonts (icons)                   | none                                                                                                            | `grep -rn "material-icons\\                                                                                                                                                                                                                 | Material Icons" src`finds no ligature usage;`@mui/icons-material`renders SVGs. The app's`index.html` loads Google's Material Icons, but the gallery deliberately does not. |

Glyph PBFs are served through the Playwright fixture rather than Vite's `public/` because
fontstack names contain spaces and commas, which makes a static path fragile.

## Determinism

Verified: two consecutive runs of the same commit produce byte-identical PNGs
(`visual:compare` → `1 identical, 0 changed, 0 new, 0 missing`).

What makes it deterministic:

- fixed viewport (1440×900), `deviceScaleFactor: 1`, `locale: en-US`, `timezoneId: UTC`
- `--use-gl=angle --use-angle=swiftshader` (software WebGL, no GPU variance)
- all network intercepted; no real tiles, fonts, telemetry or analytics
- mapbox telemetry and the map-sessions request disabled via `mapboxgl.config.EVENTS_URL`
- map `projection="mercator"` (the app default is `globe`, which is animation/fog-heavy)
- mapbox logo hidden with CSS; `attributionControl={false}`; `interactive={false}`
- screenshots taken after map `idle`, `document.fonts.ready` and two rAFs
- self-hosted Lato; no Google Fonts link in `visual/index.html`

## Decisions and deviations from the phase 0 plan

- **Single static entry (`visual/main.ts`).** `src/config.ts` calls `setAPIConfig()`
  for `terraso-client-shared`, and parts of the shared package read that config while
  modules are being evaluated, so `terraso-web-client/config` must be evaluated first.
  `main.ts` lists it before `import './gallery'` with `// prettier-ignore` guards, and
  both are static imports so `window.mount` exists by the `load` event (Playwright's
  built-in `mount` fixture evaluates immediately after `page.goto`).
- **`sideEffects` in `package.json` must include `visual/**`.** The package declares
  `"sideEffects": ["src/config.ts"]`, which makes every other module side-effect-free
  to Rollup. Without `visual/**` in that list, `import './gallery'` is tree-shaken out
  of the build and the gallery never defines `window.mount`.
- **`mode: 'visual'`** in `vite.visual.config.ts` (plus `envDir` pointed at the repo root)
  is what makes Vite load `.env.visual`; without it the token would be `undefined`.
- **`define: { 'import.meta.env.ENV': 'visual' }`** — `src/monitoring/analytics.js`
  imports plausible through `AppWrappers` and calls `enableAutoPageviews()` at module
  load. `TERRASO_ENV` defaults to `'development'`, which enables `trackLocalhost` and
  would fire a request to `plausible.io` (aborted by the guard, but noisy and a real
  escape attempt). Setting the env to `'visual'` disables it. The bundle confirms
  `TERRASO_ENV === "visual"` and the browser logs
  `[Plausible] Ignoring event because website is running locally`.
- **`mapboxgl.config.EVENTS_URL` is a getter**, so a plain assignment throws in ESM
  (strict mode). `visual/gallery.tsx` assigns inside `try`, then falls back to
  `Object.defineProperty(..., { value: '' })`. Verified: no request to
  `events.mapbox.com` and no `map-sessions` call.
- **Lato 400/700**, not 400/500/700 (Lato has no 500).
- **Material Icons font skipped** (not used by the app source).
- **`Noto Sans Regular` glyphs**, not `Open Sans Regular` (the documented URL 404s).
- **`projection="mercator"`** rather than the app default `globe`, for determinism.
- **Playwright's built-in `mount()` fixture** is used (Playwright >= 1.62). The
  gallery exposes `window.mount({ story, props })` / `window.unmount()` exactly as the
  fixture expects; `visual/fixtures/index.ts` only merges the Mapbox routing fixture
  on top of the stock `test`.
- **`eslint.config.js` gained an override** for `visual/**` and `tests/visual/**`:
  relative imports are natural here, and Playwright's `use(...)` fixture callback trips
  `react-hooks/rules-of-hooks`. Also added `build-visual/**` to the global ignores.
- **`report/` and `.playwright/`** were added to `.gitignore` alongside the requested
  `.screenshots/` and `build-visual/`.

## Known gaps for the next phase

1. **`AppWrappers` hardcodes `BrowserRouter`.** Fine for a single story with no routes,
   but story maps / landscape routes will need a routing seam (memory router or an
   `AppWrappers` prop) before non-trivial stories can be mounted. No app code was changed
   in phase 0.
2. **`data-visual-ready` is story-local.** The `<MapReady>` component lives in
   `spike.story.tsx`; it should move to a shared `visual/components/` helper, and non-map
   stories need their own readiness signal (fonts + images + `document.fonts.ready` is
   not a substitute for "data rendered").
3. **No store/per-story state isolation.** `createStore()` is module-level in the story.
   Multiple stories mounting in one page would share it.
4. **GraphQL fixture is a stub** (`visual/fixtures/api.ts`) that throws on use. Phase 1
   needs record/replay fixtures that feed `terraso-client-shared` selectors.
5. **`visual/` and `tests/visual/` are outside `tsconfig.json`'s `include`** (`["src"]`),
   so `npx tsc --noEmit` does not typecheck them. Vite/Playwright still compile them.
   Adding a second tsconfig for the visual tree is a follow-up.
6. **Single project, single story.** No mobile viewport, no per-story options, no
   retry/flake budget, no CI wiring. The report is intentionally crude (phase 3 replaces
   it).
7. **`vite build` for the gallery emits one 5.4 MB chunk** (the whole app graph). That is
   acceptable at one story; chunking/reuse is deferred.
