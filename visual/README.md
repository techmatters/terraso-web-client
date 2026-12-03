# Visual regression harness (phase 1)

Screenshot-based visual testing for the Terraso web client, built on Playwright with a
standalone **gallery** page that mounts individual React stories. Phase 0 proved the spine
(gallery, offline map fixtures, deterministic PNGs); phase 1 turns it into a reusable
harness: API fixtures, preloaded stores, a router seam, shared readiness helpers, a mobile
project, story enumeration and a typed scenario pattern.

The real area/story-map stories are phase 2. The only stories here are the phase 0 map
spike and a throwaway `__smoke` story that proves the router seam.

```
visual/
├── index.html                 # gallery shell (no Google Fonts, no network)
├── main.ts                    # entry: loads src/config.ts, then the gallery
├── gallery.tsx                # window.mount({ story, props }) / unmount(), determinism CSS
├── fixtures/
│   ├── api.ts                 # GraphQL/REST fixture registry (aliased over the real API)
│   ├── scenario.ts            # Scenario type, defineScenarios, useStoryStore
│   ├── ready.tsx              # useVisualReady, <MapReady>, useSelectorReady
│   ├── data.ts                # daysAgo/daysAgoISO fixture timestamps
│   ├── mapbox.ts              # network interception + localhost guard (Playwright fixture)
│   ├── index.ts               # merged test/expect exports
│   └── map/glyphs-0-255.pbf   # committed glyph range (see "Assets")
├── public/map/                # offline basemap, generated + committed
│   ├── style.json
│   ├── land.geojson
│   ├── graticule-5.geojson
│   └── graticule-30.geojson
├── stories/
│   ├── spike.story.tsx        # `spike/Map` (desktop only)
│   └── __smoke.story.tsx      # `__smoke/Router` (desktop + mobile)
├── store.ts                   # store key, directory layout, run manifest
├── shot.ts                    # shot(page, id) -> PNG + index entry
├── globalTeardown.ts          # merges worker index fragments, writes run.json
└── README.md
```

Supporting files outside this directory:

| File                                    | Purpose                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| `vite.visual.config.ts`                 | Vite build for the gallery (`root: visual`, outDir `build-visual`) |
| `.env.visual`                           | `REACT_APP_MAPBOX_ACCESS_TOKEN=pk.visual-test-dummy`               |
| `playwright.visual.config.ts`           | Desktop + mobile projects, viewport, swiftshader args, web server  |
| `tests/visual/spike.spec.ts`            | Phase 0 map spike screenshot                                       |
| `tests/visual/smoke.spec.ts`            | Router smoke screenshot (desktop + mobile)                         |
| `tests/visual/stories.spec.ts`          | Mounts every registered story, writes `stories.json`               |
| `scripts/visual/build-map-fixtures.mjs` | Regenerates `visual/public/map/*` and the glyph PBF                |
| `scripts/visual/compare.mjs`            | Compares two stores, emits `report/index.html`                     |

## Commands

```bash
# One-time / after changing src/gis or the map story
npm run visual:fixtures     # regenerate map fixtures (needs network only for glyphs, once)

# Run the suite (builds the gallery, starts `vite preview` on :4173)
VISUAL_RUN=1 npx playwright test --config playwright.visual.config.ts
VISUAL_RUN=2 npx playwright test --config playwright.visual.config.ts

# Compare two runs (exit 0 only when every screenshot is identical)
npm run visual:compare -- .screenshots/<key>-run1 .screenshots/<key>-run2
```

`VISUAL_RUN` is optional; without it both runs land in the same store directory and
overwrite each other, which is fine for iteration but useless for comparison.

## Store keys, runs and manifests

```
.screenshots/<key>/run.json
.screenshots/<key>/stories.json
.screenshots/<key>/<project>/<story id>.png
.screenshots/<key>/<project>/index.json
```

`<key>` is `git rev-parse HEAD`, plus `-dirty` when the working tree has changes, plus
`-run<N>` when `VISUAL_RUN` is set. `VISUAL_STORE` can override the git SHA portion.
`.screenshots/`, `build-visual/`, `report/` and `test-results/` are gitignored.

- `stories.json` is the sorted list of story ids the gallery registered, written by the
  enumeration test. Later phases can diff it against `index.json` to detect stories that
  never got a screenshot.
- `run.json` is written by `globalTeardown` and records `store`, `gitSha`, `dirty`,
  `node`, `playwright`, `platform`, `arch`, project viewports under `projects`, and
  `VISUAL_RUN`.

`index.json` is written by `globalTeardown` from per-worker `index.<workerIndex>.json`
fragments, so `fullyParallel` runs never race on a single file.

## Adding a story

A story is any named export in `visual/stories/*.story.tsx`; its id is
`<file-base>/<ExportName>` (`visual/stories/spike.story.tsx` → `spike/Map`). Files whose
base starts with `__` (e.g. `__smoke.story.tsx`) are harness self-tests, not app stories.

```tsx
// visual/stories/example.story.tsx
import { useState } from 'react';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';
import theme from 'terraso-web-client/theme';

import { useStoryStore } from '../fixtures/scenario';
import { useVisualReady } from '../fixtures/ready';

const Example = (props: { scenario?: string }) => {
  const store = useStoryStore();
  useVisualReady(); // synchronous story: mark ready after fonts + 2 frames

  return (
    <AppWrappers store={store} theme={theme} permissionsRules={rules}>
      <div>...</div>
    </AppWrappers>
  );
};

export const Page = Example;
```

Then in a spec:

```ts
import { blockedRequests, expect, test } from '../../visual/fixtures';
import { shot } from '../../visual/shot';

test('example page renders', async ({ mount, page }) => {
  await mount('example/Page', { scenario: 'default' });
  await shot(page, 'example/Page');
  expect(blockedRequests).toEqual([]);
});
```

`window.mount({ story, props })` rejects on an unknown story id or on a render error
(React error boundary + `window.onerror` / `unhandledrejection`). Each mount clears API
fixtures first, then renders into a fresh root.

### Scenarios

`visual/fixtures/scenario.ts` defines the typed pattern:

```ts
type Scenario<P = undefined> = {
  props?: P;
  api?: ApiFixtures;
  store?: Partial<AppState>;
};

const SCENARIOS = defineScenarios<{ scenario?: string }>({
  default: {
    props: { scenario: 'default' },
    api: { StoryMapForm: { storyMap: { id: '1', title: 'Default' } } },
    store: { storyMap: { /* preloaded slice */ } },
  },
  empty: { props: { scenario: 'empty' }, api: { StoryMapForm: { storyMap: null } } },
});
```

A story selects a scenario from its props and applies the scenario's API fixtures in its
render body (before children start fetching):

```tsx
import { setApiFixtures } from '../fixtures/api';

export const Page = ({ scenario = 'default' }: { scenario?: string }) => {
  const current = SCENARIOS[scenario] ?? SCENARIOS.default;
  const store = useStoryStore(current.store);
  setApiFixtures(current.api ?? {});
  ...
};
```

`useStoryStore(initialState?)` creates exactly one store per mount with
`createStore(initialState)`. It does **not** rebuild the store when props change: the
argument is only read by the `useState` initializer. Do not expect `mount.update(props)` /
a scenario prop change to re-run it; remount the story instead.

### API fixtures

`visual/fixtures/api.ts` replaces `terraso-client-shared/terrasoApi/api` at build time
(alias in `vite.visual.config.ts`); no story performs real network I/O.

- `setApiFixtures({ OperationName: data, rest: { '/path': body } })`
- `clearApiFixtures()` — called by the gallery at the start of every mount
- `requestGraphQL(query, variables)` — extracts the operation name from the codegen
  document string (`/\b(?:query|mutation|subscription)\s+(\w+)/`, falling back to
  `anonymous`) and returns the fixture for that key. The real function resolves to the
  top-level `data` object, so fixtures are shaped `{ [field]: value }`. An unmapped
  operation throws an error naming the operation and listing the available fixtures.
- `request({ path, body, headers })` — looks up `rest[pathname]` (origin/query stripped).
  An unmapped path throws with the available paths.

Fixtures are cloned per call, like a fresh JSON response, so story code mutating data
cannot leak into another mount.

Timestamps: do not hard-code absolute dates that feed "3 days ago" UI. Use
`daysAgo(n)` / `daysAgoISO(n)` from `visual/fixtures/data.ts` (offsets from `Date.now()`)
so relative labels do not drift across days. The harness deliberately does not mock the
clock (see "Determinism").

### Readiness helpers

`visual/fixtures/ready.tsx`:

| Helper                             | Use                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| `useVisualReady(ready = true)`     | After `ready`, waits `document.fonts.ready` + 2 rAFs, then sets `[data-visual-ready]`.     |
| `<MapReady onReady={() => ...} />` | Rendered inside `<Map>`; waits for style/sources/tiles (20s cap) and calls `onReady`.      |
| `useSelectorReady(selector)`       | Signals ready automatically when `selector(state)` is truthy (data-fetching pages).        |

Compose the map pattern exactly as:

```tsx
const [mapReady, setMapReady] = useState(false);
const onMapReady = useCallback(() => setMapReady(true), []);
useVisualReady(mapReady);

<AppMap ...>
  ...
  <MapReady onReady={onMapReady} />
</AppMap>;
```

`shot()` waits for `document.documentElement.dataset.visualReady === 'true'`, then
`document.fonts.ready`, then two animation frames, then screenshots with
`{ animations: 'disabled', caret: 'hide' }`.

**Map stories must memoize array/object props.** `src/gis/components/Map.jsx` recreates
the mapbox instance when `center` (and some other array/object props such as
`initialLocation`/`padding`) changes identity. The `onReady` state update re-renders the
story, so an inline `center={[-100, 40]}` produces a brand-new map right before capture
(the screenshot shows only the style background). Keep these props in `useMemo`/module
constants.

### Router support

`AppWrappers` accepts an optional `router` prop:

```tsx
const defaultRouter = children => <BrowserRouter>{children}</BrowserRouter>;
// AppWrappers({ ..., router = defaultRouter })
```

The default is byte-identical to the previous hard-coded `BrowserRouter`. Stories that
need a specific location inject a memory router:

```tsx
const memoryRouter = (children: ReactNode) => (
  <MemoryRouter initialEntries={['/some/path']}>{children}</MemoryRouter>
);

<AppWrappers ... router={memoryRouter}>{children}</AppWrappers>;
```

`__smoke/Router` renders a `useLocation()` probe through `AppWrappers` with a memory
router and asserts the path on screen; `tests/visual/smoke.spec.ts` screenshots it on
desktop and mobile.

## Projects

`playwright.visual.config.ts` has two projects:

| Project   | Browser/config            | Tests                                                                 |
| --------- | ------------------------- | --------------------------------------------------------------------- |
| `desktop` | Chromium, 1440×900, DPR 1 | everything (`spike`, `__smoke`, enumeration)                          |
| `mobile`  | `devices['Pixel 7']`      | `__smoke` only; `spike.spec.ts`/`editor.spec.ts` ignored               |

Mobile uses Chromium because Playwright ignores `isMobile` for Firefox. Both projects use
the same swiftshader launch args. The enumeration test skips non-desktop projects
(`test.skip(test.info().project.name !== 'desktop')`), so `stories.json` is written once.

## Story enumeration

`tests/visual/stories.spec.ts` loads the gallery once, reads `window.visualStories`,
then mounts every id with no props. A rejected mount is rethrown as
`[visual] story "<id>" failed to mount: ...`, so a broken export or render error names the
story. It writes the sorted list to `.screenshots/<key>/stories.json` and takes no
screenshots.

## Network policy

`visual/fixtures/mapbox.ts` routes the whole browser context, before any page exists:

| Pattern                        | Behaviour                                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `**/*` (guard)                 | Anything whose origin is not `http://localhost:4173` is aborted and logged as `[visual] BLOCKED non-local request: <url>`. `data:`/`blob:`/`about:` are allowed. |
| `https://api.mapbox.com/**`    | `/styles/v1/...` is fulfilled with `visual/public/map/style.json`; everything else is aborted.                                                                   |
| `https://events.mapbox.com/**` | aborted.                                                                                                                                                         |
| `**/map/glyphs/**`             | fulfilled with `visual/fixtures/map/glyphs-0-255.pbf` (`application/x-protobuf`).                                                                                |

Playwright resolves routes last-registered-first, so the guard is registered first and the
specific routes win. Tests assert `blockedRequests` is empty, so an accidental external
request fails the test _and_ prints the URL.

## Determinism

Verified: two runs of the same commit produce byte-identical PNGs (`visual:compare` →
`0 changed`), including the map spike and the mobile smoke screenshot.

What makes it deterministic:

- fixed viewports (`desktop` 1440×900 DPR 1; `mobile` Pixel 7), `locale: en-US`,
  `timezoneId: UTC`
- `--use-gl=angle --use-angle=swiftshader` (software WebGL, no GPU variance)
- all network intercepted; no real tiles, fonts, telemetry or analytics
- mapbox telemetry and the map-sessions request disabled via `mapboxgl.config.EVENTS_URL`
- map `projection="mercator"` (the app default is `globe`, which is animation/fog-heavy)
- mapbox logo hidden with CSS; `attributionControl={false}`; `interactive={false}`
- screenshots taken after readiness, `document.fonts.ready` and two rAFs
- self-hosted Lato; no Google Fonts link in `visual/index.html`
- `visual/gallery.tsx` injects an `!important` stylesheet at module load: no animations or
  transitions, transparent caret and `::selection`, hidden scrollbars, `color-scheme:
  light`
- `html`, `body`, `#root` fill the viewport with no body margin (`#root` min-height 100%)
- fixture timestamps use `Date.now()` offsets (`daysAgo`), never dates that cross a
  relative-label boundary between runs

**`page.clock` is deliberately not installed.** It mocks `requestAnimationFrame`, which
stalls mapbox's render loop; the spike never becomes ready and the test times out.

## Assets

| Asset                           | Source                                                                                                          | Why                                                                                                                                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `land.geojson`                  | `world-atlas@3` `land-110m.json` (TopoJSON) converted with `topojson-client`, coordinates rounded to 4 decimals | Small, well-known, no runtime download. Regenerated by `npm run visual:fixtures`.                                                                                                                                                           |
| `graticule-5/30.geojson`        | generated procedurally                                                                                          | Cheap geographic texture that makes map translations obvious in diffs without any tiles.                                                                                                                                                    |
| `style.json`                    | hand-written, served from `visual/public/map/`                                                                  | Version 8, `/map/glyphs/{fontstack}/{range}.pbf`, zoom-interpolated 5° graticule opacity (0 at z3 → 0.35 at z6).                                                                                                                            |
| `fixtures/map/glyphs-0-255.pbf` | `https://demotiles.maplibre.org/font/Noto%20Sans%20Regular/0-255.pbf` (76 KB)                                   | The documented `Open Sans Regular` path on demotiles 404s; `Noto Sans Regular` is served and is a real Latin range PBF, so symbol layers/text shaping are genuinely exercised. The style's `text-font` is `["Noto Sans Regular"]` to match. |
| Fonts (UI)                      | `@fontsource/lato` 400 + 700, imported in `visual/gallery.tsx`                                                  | Lato ships no 500 weight, so 400/700 are the ones imported (the app CSS also asks for 500 — the browser synthesizes/falls back, deterministically).                                                                                         |
| Fonts (icons)                   | none                                                                                                            | `grep -rn "material-icons\|Material Icons" src` finds no ligature usage; `@mui/icons-material` renders SVGs. The app's `index.html` loads Google's Material Icons, but the gallery deliberately does not.                                  |

Glyph PBFs are served through the Playwright fixture rather than Vite's `public/` because
fontstack names contain spaces and commas, which makes a static path fragile.

## Decisions and deviations from the phase 1 plan

- **MapReady is stricter than `loaded() && areTilesLoaded()`.** `mapbox` can report both
  true before GeoJSON sources have painted (the screenshot then shows only the background
  layer), so `MapReady` also requires `isStyleLoaded()` and `isSourceLoaded()` for every
  style source, retries on `idle` with `triggerRepaint()`, and has a 20s cap. This is the
  same shape as the phase 0 story-local check, moved into a helper.
- **Map props must be stable.** `Map.jsx`'s creation effect depends on `center` (and
  `initialLocation`) by identity. The readiness state update re-renders the story; with an
  inline `center` array the map is torn down and recreated just before capture. The spike
  memoizes `center`; this is documented above as a rule for phase 2 map stories. (The
  alternative — changing `Map.jsx`'s effect dependencies — was left out of phase 1 to keep
  app changes minimal.)
- **`Layer` now returns `null`.** The component implicitly returned `undefined`, which is
  fine at runtime but not a valid JSX element type under the newly typechecked `visual/`
  tree. `return null` is behaviorally identical and makes `src` and the harness agree.
- **`AppWrappers` gained an optional `router` prop** with a default that renders the exact
  previous tree. This is the only routing-related app change; all existing tests
  (`StoryMap`, `AppBar`, `Map`) still pass.
- **Mobile is Chromium** (`devices['Pixel 7']`): Playwright ignores `isMobile` for Firefox.
- **Enumeration runs on desktop only.** `stories.json` does not depend on viewport, and
  mobile-only/desktop-only stories are a phase 2 concern.
- **The determinism stylesheet is injected by `gallery.tsx`**, not `index.html`, so it also
  applies to the dev server and any future gallery entry point. It uses `!important`
  because app CSS is imported after the gallery's own styles.
- **No clock mocking.** Timestamps in fixtures must be offsets; `page.clock` is documented
  as forbidden for map stories (and unused everywhere).
- **`tsconfig.json` now includes** `visual`, `tests/visual`, both visual configs and
  `scripts/visual/*.mjs` (with `src` retained). `npx tsc --noEmit` typechecks the harness.
- **The API seam is browser-side and has no Playwright imports**, so stories and specs can
  both call `setApiFixtures`/`clearApiFixtures`; the gallery clears fixtures on every mount
  to prevent leakage across stories in one page.
- **`__smoke/Router` is intentionally tiny** and stays in the suite: it screenshots the
  memory-router path on both projects, which proves the routing seam without any real
  area story.

## Known gaps for phase 2

1. **Real area/story-map stories** are not written yet; the scenario pattern and API
   fixtures are ready for them.
2. **API fixtures are hand-written**, not recorded/replayed from a backend. Phase 2 may
   add a recorder that serialises GraphQL operations into `visual/fixtures/data/`.
3. **Enumeration mounts each story with no props**, so a story that requires a prop or
   scenario to render must default safely.
4. **The compare report is intentionally crude**; phase 3 replaces it.
5. **`vite build` for the gallery emits one ~5 MB chunk** (the whole app graph). That is
   acceptable at this story count; chunking/reuse is deferred.
