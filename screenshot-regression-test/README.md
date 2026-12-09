# Screenshot regression test harness

Renders real app components in a minimal Vite "gallery", captures deterministic
PNGs with Playwright, stores them under `.screenshots/`, and diffs two stores
into a static report.

Scope of this branch: the full story catalogue (`landscape-view`,
`landscape-list`, `landscape-form`, `visualization`, `story-map-viewer`,
`story-map-editor`, `story-map-update`), two Playwright projects (`desktop` at
1440x900 and `mobile` at the Pixel 7 viewport, both `deviceScaleFactor: 1`), and
the diff/report viewer. CI runs it on pull requests (see [CI](#ci)).

## Commands

```bash
# Run the suite on both projects. Builds the gallery first (vite build) and
# serves it with `vite preview --port 4173`; existing servers on that port are
# reused locally.
npm run screenshot-regression-test:test

# Build only (also refreshes GraphQL types).
npm run build:screenshot-regression-test

# Store key overrides (see "Store layout").
SCREENSHOT_REGRESSION_TEST_RUN=1 npm run screenshot-regression-test:test
SCREENSHOT_REGRESSION_TEST_STORE=baseline npm run screenshot-regression-test:test

# Diff two stores and write report/ (see "Diffing two stores").
npm run screenshot-regression-test:compare -- <storeA> <storeB>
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
- `<project>` is the Playwright project (`desktop` or `mobile`); `<id>` is
  whatever the spec passes to `shot()`, by convention `<story>/<view>`, e.g.
  `landscape-view/view.png` or `story-map-viewer/viewer.png`.
- The directory is gitignored: screenshots are build output, not fixtures.

## Projects

- `desktop`: 1440x900, Chromium with the SwiftShader arguments.
- `mobile`: the `Pixel 7` descriptor with `deviceScaleFactor: 1`; the descriptor
  sets 2.625, which produced non-deterministic rasters. Same Chromium arguments.
  `story-map-editor.spec.ts` and `story-map-update.spec.ts` are ignored on this
  project: the app renders a small-screen preview instead of the editor form.

## Story catalogue

Story ids are `<file-base>/<ExportName>`, e.g. `landscape-view/View` for
`stories/landscape-view.story.tsx` -> `export const View`.

| Story id                      | Captures                                                                                                                                  | Projects        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `landscape-view/View`         | `landscape-view/view`                                                                                                                     | desktop, mobile |
| `landscape-list/List`         | `landscape-list/list`, `landscape-list/directory`                                                                                         | desktop, mobile |
| `landscape-form/Form`         | `landscape-form/form`                                                                                                                     | desktop, mobile |
| `visualization/Visualization` | `visualization/visualization`                                                                                                             | desktop, mobile |
| `story-map-viewer/Viewer`     | `story-map-viewer/viewer`                                                                                                                 | desktop, mobile |
| `story-map-editor/Editor`     | `default`, `chapter-selected`, `add-media`, `preview`, `long-content`, `no-chapters` under `story-map-editor/`                            | desktop only    |
| `story-map-update/Flow`       | `creation`, `titled`, `chapter`, `content`, `media`, `dataset`, `alignment`, `preview-title`, `preview-chapter` under `story-map-update/` | desktop only    |

## Stateful fixtures and the story map flow

Static API fixtures are values; a fixture can also be a handler that is called
and awaited per request, with the result cloned for the caller:

- GraphQL: `(variables) => value | Promise<value>`, keyed by operation name.
- REST: `(request: { path, body, headers }) => value | Promise<value>`, keyed
  by pathname. `body` is the `FormData` for uploads (`body.get(...)`,
  `body.getAll('files')`).

`fixtures/storyMapServer.ts` builds on that with a minimal in-memory story map
server for the create/edit flow. It models only the current story map and its
map layers: parses `title`, `configuration` and uploaded `files` from FormData,
replaces referenced media `contentId`s with the uploaded data URLs in `url` and
`signedUrl`, and returns the REST and GraphQL response shapes the flow expects.
Handled GraphQL operations: `fetchStoryMapForm`, `visualizationConfigs`,
`dataEntryWithGeojson`, `addMapLayer`. Handled REST paths: `/story-map/add/`,
`/story-map/update/`, `/shared-data/upload/`. The server is exposed as
`window.__storyMapServer` (`saves` counter and `records`) so the spec can wait
for autosave requests instead of the transient saving label and assert the
persisted configuration.

`stories/story-map-update.story.tsx` starts at `/tools/story-maps/new` with
`StoryMapNew` and `StoryMapUpdate` on the edit route. The spec types a title,
lets autosave create the map and navigate to the edit route, then adds a
chapter, content, two media files, a GeoJSON map layer, changes alignment and
previews the title page and chapter. `public/map/flow-points.geojson` is the
single GeoJSON source: the spec uploads its bytes, the server stores the
uploaded text for `dataEntryWithGeojson`, and the saved layer's
`geojsonSignedUrl` is a `data:application/geo+json,...` URL derived from that
text.

## Diffing two stores

Capture the same specs twice under different run keys, then compare the stores:

```bash
SCREENSHOT_REGRESSION_TEST_RUN=1 npm run screenshot-regression-test:test
SCREENSHOT_REGRESSION_TEST_RUN=2 npm run screenshot-regression-test:test
npm run screenshot-regression-test:compare -- \
  .screenshots/$(git rev-parse HEAD)-run1 \
  .screenshots/$(git rev-parse HEAD)-run2
```

`compare` writes `report/` (`--out <dir>` to change it) and exits 0 when
screenshots differ; `--fail-on-diff` exits 1 on any changed, new or removed
screenshot. Files are compared with sha256 first; only differing bytes are
decoded with `pngjs` and fed to `pixelmatch` (threshold 0.1), and each changed
screenshot gets a diff PNG.

```
report/
├── index.html      # static shell + inlined manifest
├── report.css      # viewer styles
├── report.js       # viewer behaviour
├── manifest.json   # counts, entries, statuses
├── images/before/  # before/after PNGs per project
└── diffs/          # pixelmatch output for changed screenshots
```

Statuses are `identical`, `changed`, `new` (only in the second store) and
`missing` (only in the first store, labelled "Removed" in the report).

Each card offers four views (Side-by-side, Slider, Pixel Diff, Fade), collapses,
and is keyboard-reachable: `j`/`k` or arrows select, `Enter` collapses, `1`-`4`
switch mode, `h`/`l` move the slider or fade opacity, `f` filters changed. The
sidebar mirrors the tree and `#<project>/<id>` deep-links one screenshot; the
palette follows `prefers-color-scheme`.

`index.html` is meant to be opened directly, from `file://` or inside an iframe:
`report.css` and `report.js` are relative classic scripts, the manifest is
inlined as `window.__MANIFEST__`, and nothing is fetched. Serve or copy the whole
directory to keep those relative paths valid; edit the sources under
`scripts/screenshot-regression-test/report/`, not the generated copies.

## CI

`.github/workflows/screenshot-regression-test.yml` runs on `pull_request` (any
base branch) and on manual `workflow_dispatch`. It never gates a pull request:
`compare.mjs` is never called with `--fail-on-diff`, there is no required check,
and baseline/deploy/comment failures do not fail the run. The job fails only
when the head suite or the comparison itself breaks.

Permissions are `contents: read` and `pull-requests: write`. A concurrency group
per PR cancels the previous run when a new push arrives.

### Baseline strategy

Every pull request runs the suite twice:

| Run               | Store                                                             | Where                                                              |
| ----------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| baseline (before) | `SCREENSHOT_REGRESSION_TEST_STORE=<merge-base sha>`               | detached `git worktree` at `git merge-base origin/<base_ref> HEAD` |
| head (after)      | `SCREENSHOT_REGRESSION_TEST_STORE=<github.sha>` (PR merge commit) | the PR checkout                                                    |

There is no cache and no run on `push` to `main`: the baseline is always
produced by the worktree run, so a report never depends on cache state.

The worktree run does `git worktree add --detach`, `npm ci`,
`npx playwright install chromium`, then the suite. Its output is copied into
`.screenshots/<base sha>` in the PR workspace. If the run fails, the merge-base
does not contain `playwright.screenshot-regression-test.config.ts`, or the
copied store has no PNG, the report is generated against an empty
`.screenshots/no-baseline` store and every screenshot is classified `new`; the
job still succeeds.

`workflow_dispatch` has no base commit, so it always takes the no-baseline path:
a smoke run that reports every screenshot as new.

### Workers Preview deployment

Same-repository pull requests deploy `report/` as a Cloudflare Workers Preview.
`wrangler preview` creates or updates the `pr-<number>` Preview under the single
`web-app-screenshot-test` Worker:

```bash
npx wrangler@4.171.0 preview --name "pr-<number>" --tag "<head sha>" --json
```

`wrangler.jsonc` at the repository root points `assets.directory` at `./report`;
the Worker has no script or bindings beyond the empty `previews: {}` block that
`wrangler preview` requires. The command needs Wrangler >= 4.135.0 (the workflow
pins 4.171.0).

Each deploy returns two URLs, read defensively from the `--json` output with
`jq` (`.preview.urls[0]` and `.deployment.urls[0]`, with `.preview.url` /
`.deployment.url` fallbacks) and a `*.workers.dev` `grep` fallback if the JSON
shape changes:

- **Preview URL** — stable for the PR, always serving the latest deploy. The
  comment links it as `Report`.
- **Deployment URL** — immutable for that commit's deploy. The comment links it
  as `This deployment`.

Previews are public by default and `workers.dev` responses carry
`X-Robots-Tag: noindex`.

#### Required secrets

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Account-owned API token with the Workers **Editor** role scoped to the individual Worker `web-app-screenshot-test` |
| `CLOUDFLARE_ACCOUNT_ID` | The Cloudflare account that owns the Worker |

Create the token under **Manage Account -> Account API Tokens** (account-owned;
the `wrangler login` OAuth flow does not support granular permissions), scoped to
**Individual Workers -> `web-app-screenshot-test`** with the Workers **Editor**
role.

Do not reuse a Pages token. Cloudflare Pages permissions are account-wide
("Cloudflare Pages: Edit") with no per-project filter, so a leaked Pages token
could touch every Pages project. Workers supports resource-level roles, and a
token scoped to this Worker can only act on this Worker; account-wide Pages
tokens do not work here.

Per-Worker token creation has two known rough edges: it may require a Super
Administrator, and some accounts reject the per-Worker resource type with
`com.cloudflare.edge.worker.script is not a supported resource type`. If that
happens, fall back to the Workers product **Editor** role, which is
account-wide.

#### One-time bootstrap

A per-Worker API token cannot create Workers, so `web-app-screenshot-test` must
exist before the first Preview deploy. Create it once with an
admin/product-scoped token (or from the dashboard):

```bash
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npx wrangler@4.171.0 deploy
```

`wrangler deploy` publishes whatever `report/` contains at the time (an empty
directory is fine) to the Worker's production URL. The workflow only
creates/updates Previews; it never touches the production deployment.

#### Preview lifecycle

- Every push to a same-repository PR creates or updates the `pr-<number>`
  Preview. The Preview URL always serves the latest deploy; each deploy keeps an
  immutable Deployment URL tagged with the head SHA.
- Closing or merging the PR runs a `cleanup` job that deletes the Preview with
  `npx wrangler@4.171.0 preview delete --name "pr-<number>" --skip-confirmation
  --worker-name web-app-screenshot-test`. It only runs for same-repository PRs
  and when the token secret exists.
- Previews also age out automatically: a Worker keeps up to 100 Previews on the
  free plan (500 paid), and each Preview keeps up to 100 deployments, pruning
  oldest-first. The explicit delete is hygiene, not a hard requirement.
- Deploy and cleanup are best-effort (`continue-on-error` / warning-only): a
  missing token, a Cloudflare outage or an already-deleted Preview never fails
  the job. Fork PRs never receive the secrets, so they still run the suite and
  upload the artifact but skip deploy and comment.

The Cloudflare credentials are scoped to the deploy step, so the Playwright
suite (which runs PR code) never sees them.

### Artifacts and comment

Artifacts are named
`screenshot-regression-test-<full head sha>-<run id>-<run attempt>` and contain
`.screenshots/` and `report/`, with 14-day retention. Download the artifact and
open `report/index.html` to inspect it; the report is static and works from
`file://`.

On same-repository PRs the workflow builds the comment with
`scripts/screenshot-regression-test/ci-summary.mjs` and posts or updates a
single PR comment (matched by the hidden `<!-- screenshot-regression-test -->`
marker). The comment has the counts, a `Report` link to the hosted Preview and
a `This deployment` link to the immutable Deployment URL when available, links
to the commit and workflow run, and a note when there is no baseline. Without a
report URL it falls back to the artifact sentence. Fork PRs have a read-only
token: the suite and artifact upload still run, but the comment step is skipped.

## How the gallery works

- `screenshot-regression-test/index.html` + `main.ts` load `gallery.tsx`. The
  entry is static so `window.mount` exists before Playwright's `load` event.
- `gallery.tsx` eagerly globs `./stories/*.story.tsx`, registers every exported
  function under `<file-base>/<ExportName>` and exposes
  `window.mount({ story, props })` / `window.unmount()`. Playwright 1.65's
  built-in `mount` fixture calls `window.mount` after `page.goto(baseURL)`.
- The catalogue table above lists every registered story id.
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
   Stateful handler examples live in "Stateful fixtures and the story map
   flow".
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
  dummy token shaped as `pk.<base64 JSON>` so both Mapbox GL and the
  mapbox-sdk geocoder control accept it; `vite.config` loads it via `envDir`/`mode`.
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
