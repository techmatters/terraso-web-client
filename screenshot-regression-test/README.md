# Screenshot regression test harness

Renders real app components in a minimal Vite "gallery", captures deterministic
PNGs with Playwright, and stores them under `.screenshots/`. Nothing is compared
here yet: this branch captures, later work diffs.

Scope of this branch: the harness core plus two areas (`landscape-view`,
`story-map-viewer`) and a single `desktop` project (1440x900, `deviceScaleFactor:
1`). Diff/report tooling, CI and the remaining stories are follow-ups.

## Commands

```bash
# Run both specs. Builds the gallery first (vite build) and serves it with
# `vite preview --port 4173`; existing servers on that port are reused locally.
npm run screenshot-regression-test:test

# Build only (also refreshes GraphQL types).
npm run build:screenshot-regression-test

# Store key overrides (see "Store layout").
SCREENSHOT_REGRESSION_TEST_RUN=1 npm run screenshot-regression-test:test
SCREENSHOT_REGRESSION_TEST_STORE=baseline npm run screenshot-regression-test:test
```

`npx playwright test --config playwright.screenshot-regression-test.config.ts`
is equivalent; `--project`, `-g`, `--headed` all work as usual. Playwright
retries a failed test once (`retries: 1`) locally and in CI.

## Store layout

```
.screenshots/<storeKey>/<project>/<id>.png
```

- `<storeKey>` defaults to the git SHA of the working tree, with `-dirty`
  appended when `git status --porcelain` is non-empty, and `-run<N>` appended
  when `SCREENSHOT_REGRESSION_TEST_RUN=N`.
- `SCREENSHOT_REGRESSION_TEST_STORE` replaces the SHA entirely (still gets the
  `-dirty`/`-run<N>` suffixes), so two checkouts can share a name.
- `<project>` is the Playwright project (`desktop`); `<id>` is whatever the spec
  passes to `shot()`, by convention `<story>/<view>`, e.g.
  `landscape-view/view.png` or `story-map-viewer/viewer.png`.
- The directory is gitignored: screenshots are build output, not fixtures.

## How the gallery works

- `screenshot-regression-test/index.html` + `main.ts` load `gallery.tsx`. The
  entry is static so `window.mount` exists before Playwright's `load` event.
- `gallery.tsx` eagerly globs `./stories/*.story.tsx`, registers every exported
  function under `<file-base>/<ExportName>` and exposes
  `window.mount({ story, props })` / `window.unmount()`. Playwright 1.65's
  built-in `mount` fixture calls `window.mount` after `page.goto(baseURL)`.
- A story id is therefore `landscape-view/View` for
  `stories/landscape-view.story.tsx` -> `export const View`.
- `vite.screenshot-regression-test.config.ts` sets the Vite root to
  `screenshot-regression-test/`, aliases `terraso-web-client` to `./src`, and
  swaps `terraso-client-shared/terrasoApi/api` for `fixtures/api.ts`, so stories
  never reach the network.

## Adding a story

1. Create `screenshot-regression-test/stories/<area>.story.tsx` and export the
   components to capture:

   ```tsx
   export const View = () => {
     const store = useStoryStore(INITIAL_STATE); // store hook from fixtures/scenario.ts
     setApiFixtures({ landscapes: { edges: [] } }); // fixtures/api.ts
     useVisualReady(); // fixtures/ready.tsx
     return (
       <AppWrappers store={store} theme={theme} permissionsRules={rules}>
         <TheComponent />
       </AppWrappers>
     );
   };
   ```

2. Feed data through `setApiFixtures` (GraphQL operations keyed by operation
   name, or `rest` keyed by pathname). Values are static JSON (`JsonValue`) or
   handlers: `(variables) => value | Promise<value>` for GraphQL, and
   `(request: { path, body, headers }) => value | Promise<value>` for REST
   (`body` is `FormData` for uploads, inspect with `body.get(...)`). Handler
   types are checked, so a wrong signature is a TypeScript error. Handlers are
   invoked and awaited per request, then their result is cloned with
   `structuredClone` (static values are cloned too) so mutations cannot leak
   between mounts; handler failures and non-structured-cloneable results throw
   with the fixture label and the original error as `cause`. Missing fixtures
   throw with the list of available keys instead of hitting the network.
3. Signal readiness with `useVisualReady()` for synchronous renders, or
   `useSelectorReady(state => ...)` when a redux thunk has to resolve first.
   Mounting a component is not enough: without the signal `shot()` times out.
4. Add `tests/screenshot-regression-test/<area>.spec.ts`:

   ```ts
   import {
     expect,
     test,
   } from '../../screenshot-regression-test/fixtures/mapbox';
   import { shot } from '../../screenshot-regression-test/shot';

   test('landscape view renders', async ({ mount, page }) => {
     await mount('landscape-view/View');
     await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
     await shot(page, 'landscape-view/view');
   });
   ```

5. Prefer assertions on visible text/roles before the capture: a readier page
   is a more stable screenshot, and it names what the image is supposed to show.

## Mapbox network policy

Screenshots must not depend on the network or a real token:

- `.env.screenshot-regression-test` holds `REACT_APP_MAPBOX_ACCESS_TOKEN=pk…`
  dummy token; `vite.config` loads it via `envDir`/`mode`.
- `REACT_APP_MAPBOX_DISABLE_EFFECTS=true` in the same file makes `Map` skip the
  DEM/terrain source, the `sky` layer and `setFog`; all three animate and
  dither, so they can never produce a byte-stable capture. Panning/zooming the
  gallery will look flatter than the app for that reason. Byte-stability is a
  fast path in `compare.mjs`, not the determinism bar (see below).
- `gallery.tsx` forces `mapboxgl.config.EVENTS_URL = ''`, which disables
  telemetry **and** the map-sessions auth request (a 401 there wipes the WebGL
  canvas mid-capture).
- `fixtures/mapbox.ts` overrides the `context` fixture and installs routes
  before the first page exists:
  - `**/*` -> anything not on `baseURL`/`data:`/`blob:`/`about:` is aborted and
    pushed to `blockedRequests`;
  - `https://api.mapbox.com/styles/v1/**` -> `public/map/style.json`;
  - `https://events.mapbox.com/**` -> aborted;
  - `**/landscape/*.jpg` -> served from the repo's `public/landscape/`;
  - `**/map/glyphs/**` -> `fixtures/map/glyphs-0-255.pbf`.
- No terrain DEM route is needed: with effects disabled `Map` never adds the
  `mapbox-dem` source, so nothing asks for a terrain tile.
- `blockedRequests` is asserted empty by an auto fixture on that `test` object,
  so a spec that accidentally lets a request escape fails without repeating the
  assertion.

To update the local basemap style, edit
`screenshot-regression-test/public/map/style.json` (ignored by prettier via
`.prettierignore`); it is served verbatim, so relative `map/…` URLs resolve
against the preview server.

## Readiness and settling

`shot()` waits in this order, and each step exists because of a real failure
mode:

1. `[data-screenshot-regression-test-ready="true"]` — set by
   `useVisualReady`/`useSelectorReady` after `document.fonts.ready` and two
   animation frames. 60s cap.
2. `document.fonts.ready` again in the page, plus two animation frames.
3. `settle()` (`fixtures/maps.ts`): scroll containers must stop moving
   (`waitForLayoutStable`), then every `.mapboxgl-map` element must carry
   `data-map-idle="true"`, followed by two animation frames. With no map
   mounted this is a no-op, so non-map stories pay nothing.
4. Capture until two consecutive frames are byte-identical (4 attempts, 150ms
   apart), so a late layer or source cannot leave a half-painted map in the
   store. A capture that never stabilises logs a warning but is still written.

The idle signal comes from `src/gis/components/Map.jsx`: `idle` sets
`data-map-idle="true"` on the map container, `movestart`/`sourcedata`/
`styledata` clear it. That is observability for screenshot/e2e tests only — the
app ignores the attribute — and it replaces reaching into mapbox internals from
Playwright. `fixtures/maps.ts` therefore just waits on the DOM.

The story map viewer similarly marks the active title/chapter `section` in
`src/storyMap/components/StoryMap.jsx` with `data-active="true"`/`"false"`
alongside its opacity styling, so specs can assert the active step without
parsing CSS. It is test metadata only and the app ignores it.

## Determinism bar

The gate is `compare.mjs` reporting **0 changed** across runs, not byte equality.
Byte hashes are only a fast path: two PNGs that decode to the same pixels are
reported `identical` with the reason "PNG bytes differ but pixels are
identical", and the card shows that reason.

Mapbox's first style build is wall-clock sensitive, so a capture taken after a
camera transition can differ by a few units per channel between otherwise
identical runs — on `story-map-viewer/chapter`, roughly 1-8/255 over tile seams
and the globe limb. That is not atmosphere dither: with effects disabled the fog
is `null`, there is no terrain or sky layer, and `painter._atmosphere` is never
built. `pixelmatch`'s threshold (0.1) is about 50x that delta, so the report
still classifies the capture as identical and it is kept.

If a future renderer pushes the delta past the threshold, the capture will start
reporting `changed` on every run. That is the signal to drop it or fix the
source — not to add a tolerance or a mask.

Determinism is further helped by a stylesheet injected in `gallery.tsx`:
animations, transitions, carets, scrollbars and text selection are disabled, and
`color-scheme: light` is forced. Prefer that over per-story CSS hacks.

## Notes

- `fixtures/data.ts` has `daysAgo`/`daysAgoISO` helpers for fixtures whose UI
  prints relative timestamps; the clock is not mocked.
- `AppWrappers` takes `router` (component) plus `routerProps`, so a story can
  mount with `router={MemoryRouter}` and
  `routerProps={{ initialEntries: ['/landscapes/test-landscape'] }}` instead of
  a real browser history.
- Port 4173 is hard-coded in the Playwright config; kill a stale
  `vite preview` before debugging builds, since `reuseExistingServer` will
  otherwise serve the previous bundle.
