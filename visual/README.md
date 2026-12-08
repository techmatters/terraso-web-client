# Visual regression harness (phase 5)

Screenshot-based visual testing for the Terraso web client, built on Playwright with a
standalone **gallery** page that mounts individual React stories. Phase 0 proved the spine
(gallery, offline map fixtures, deterministic PNGs); phase 1 turned it into a reusable
harness: API fixtures, preloaded stores, a router seam, shared readiness helpers, a mobile
project, story enumeration and a typed scenario pattern. Phase 2 adds the real catalogue:
story map viewer/editor, landscape view/list, a data visualization and a landscape form,
with interaction states in the editor and a browser-side map registry for stories that
render `<Map>` internally. Phase 3 replaces the crude compare output with a standalone,
iframe-friendly viewer and makes the compare command report-only by default. Phase 4 adds
the pull request workflow: a cached merge-base baseline, a Cloudflare Workers Preview of the
report, and an upserted summary comment. Phase 5 rebuilds the viewer around a responsive
light/dark layout, a hierarchical screenshot tree, per-card modes and an on-image slider;
phase 6 flattens the list into project groups with per-card collapse, restores the Fade
opacity range and drives both the cards and the tree from one ordered model. The story maps
use a low-zoom globe so the visual samples show the curvature of the earth and broad land
boundaries.

Current catalogue: **20 screenshots** for 6 stories (desktop 13, mobile 7).

```
visual/
├── index.html                 # gallery shell (no Google Fonts, no network)
├── main.ts                    # entry: loads src/config.ts, then the gallery
├── gallery.tsx                # window.mount({ story, props }) / unmount(), determinism CSS
├── fixtures/
│   ├── api.ts                 # GraphQL/REST fixture registry (aliased over the real API)
│   ├── scenario.ts            # Scenario type, defineScenarios, useStoryStore
│   ├── ready.tsx              # useVisualReady, <MapReady>, useSelectorReady
│   ├── mapRegistry.ts         # browser-side Proxy registry of live mapbox maps
│   ├── maps.ts                # Node-side settle/waitForMapsIdle/layout helpers
│   ├── mapTypes.ts            # shared VisualMapHandle + window.__visualMaps type
│   ├── data.ts                # daysAgo/daysAgoISO fixture timestamps
│   ├── mapbox.ts              # network interception + localhost guard (Playwright fixture)
│   ├── index.ts               # merged test/expect exports
│   └── map/glyphs-0-255.pbf   # committed glyph range (see "Assets")
├── public/map/                # offline basemap, generated + committed
│   ├── style.json
│   ├── land.geojson
│   ├── graticule-5.geojson
│   ├── graticule-30.geojson
│   └── terrain.png            # flat 256×256 DEM tile (see "Assets")
├── stories/
│   ├── story-map-viewer.story.tsx   # `story-map-viewer/Viewer`
│   ├── story-map-editor.story.tsx   # `story-map-editor/Editor` (3 scenarios)
│   ├── story-map-globe.ts           # shared low-zoom globe positions/bounds
│   ├── landscape-view.story.tsx     # `landscape-view/View`
│   ├── landscape-list.story.tsx     # `landscape-list/List`
│   ├── visualization.story.tsx      # `visualization/Visualization`
│   └── landscape-form.story.tsx     # `landscape-form/Form`
├── types/xlsx.d.ts            # local `xlsx` module shim (exports resolution)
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
| `tests/visual/stories.spec.ts`          | Mounts every registered story, writes `stories.json`               |
| `tests/visual/story-map-viewer.spec.ts` | Story map viewer screenshot (desktop + mobile)                     |
| `tests/visual/story-map-editor.spec.ts` | Editor scenarios + interaction states (desktop only)               |
| `tests/visual/landscape-view.spec.ts`   | Landscape view screenshot (desktop + mobile)                       |
| `tests/visual/landscape-list.spec.ts`   | Landscape directory + map/table (desktop + mobile)                 |
| `tests/visual/visualization.spec.ts`    | Data visualization map layer (desktop + mobile)                    |
| `tests/visual/landscape-form.spec.ts`   | Landscape profile form (desktop + mobile)                          |
| `scripts/visual/build-map-fixtures.mjs` | Regenerates `visual/public/map/*` and the glyph PBF                |
| `scripts/visual/compare.mjs`            | Compares two stores, emits the standalone report                   |
| `scripts/visual/report.mjs`             | Report HTML/CSS/JS template (inlined by `compare.mjs`)             |
| `scripts/visual/ci-summary.mjs`         | `summary.json` -> PR comment markdown (used by the workflow)       |
| `.github/workflows/visual.yml`          | PR visual report: baseline, suite, Workers Preview deploy, comment |
| `wrangler.jsonc`                        | Workers static assets config for the report (validated fallback)   |

## Commands

```bash
# One-time / after changing src/gis or the map story
npm run visual:fixtures     # regenerate map fixtures (needs network only for glyphs, once)

# Run the suite (builds the gallery, starts `vite preview` on :4173)
VISUAL_RUN=1 npx playwright test --config playwright.visual.config.ts
VISUAL_RUN=2 npx playwright test --config playwright.visual.config.ts

# Compare two runs. Report-only by default; --fail-on-diff opts into exit 1.
npm run visual:compare -- .screenshots/<key>-run1 .screenshots/<key>-run2
npm run visual:compare -- .screenshots/<key>-run1 .screenshots/<key>-run2 --fail-on-diff

# Build the PR comment body from a report (used by .github/workflows/visual.yml).
npm run visual:ci-summary -- --report report --out /tmp/comment.md \
  --report-url https://pr-42-web-app-screenshot-test.example.workers.dev

# Validate the Workers static-assets fallback config against a generated report/.
npx wrangler@4.171.0 deploy --dry-run --outdir /tmp/wrangler-dryrun
```

`VISUAL_RUN` is optional; without it both runs land in the same store directory and
overwrite each other, which is fine for iteration but useless for comparison.

## Story catalogue (phase 2)

| Story id                      | Spec                       | Screenshot ids (desktop)                                                                              | Shows                                                                                                                                                    |
| ----------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `story-map-viewer/Viewer`     | `story-map-viewer.spec.ts` | `story-map-viewer/viewer`, `story-map-viewer/chapter`                                                 | Public `StoryMap` reader: title/subtitle/byline/outline over the map, then the image-media chapter after the outline link scrolls to it.                 |
| `story-map-editor/Editor`     | `story-map-editor.spec.ts` | `story-map-editor/default`, `chapter-selected`, `add-media`, `preview`, `long-content`, `no-chapters` | `StoryMapConfigContextProvider` + `StoryMapForm`: default editor, a selected chapter, the Add media dialog, preview mode, long header/copy, no chapters. |
| `landscape-view/View`         | `landscape-view.spec.ts`   | `landscape-view/view`                                                                                 | `LandscapeView` page: header, boundary map, About card, Members card, shared files/links.                                                                |
| `landscape-list/List`         | `landscape-list.spec.ts`   | `landscape-list/list`, `landscape-list/directory`                                                     | `LandscapeList` page: dashboard hero, clustered directory map, My Landscapes, then the directory table/cards.                                            |
| `visualization/Visualization` | `visualization.spec.ts`    | `visualization/visualization`                                                                         | `Visualization` map with the marker layer built from a spreadsheet fixture.                                                                              |
| `landscape-form/Form`         | `landscape-form.spec.ts`   | `landscape-form/form`                                                                                 | The wide landscape profile form (area types, taxonomies, population, actions).                                                                           |

Mobile runs the same five area specs (except the editor) with the same ids under
`.screenshots/<key>/mobile/`; `story-map-editor.spec.ts` is excluded by the mobile project's
`testIgnore`. `landscape-list` has a second capture because the 400px map pushes the
directory below the fold at 1440×900 (and much further down on mobile).

The viewer and editor stories opt into `projection: 'globe'` with the shared low-zoom
positions in `visual/stories/story-map-globe.ts`; the landscape view/list maps stay local to
the landscape boundary.

`stories.spec.ts` mounts every story once with no props. Every story therefore defaults to a
valid state: the editor falls back to `scenario: 'default'`, the page stories install their
API fixtures during render, and the visualization/form stories are prop-free.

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

## Compare report (phase 3)

```bash
node scripts/visual/compare.mjs <dirA> <dirB> [--out report] [--fail-on-diff]
# same thing via npm
npm run visual:compare -- .screenshots/<key>-run1 .screenshots/<key>-run2
```

`<dirA>` is the **before** store and `<dirB>` the **after** store. The command is
report-only by default: it exits `0` even when screenshots differ. Pass `--fail-on-diff`
to exit `1` when anything changed, was added or was removed. Usage errors still exit `2`.
`--out` defaults to `report/`; the report directory must be outside both stores.

### Classification

Screenshots are compared per project (`desktop`, `mobile`) over the union of ids found in
`index.json` **and** by walking the project directory for PNGs. That means a deleted PNG
whose index entry is stale is still reported as **Removed**, and an extra PNG that was never
indexed is still reported as **New**.

| Status      | Meaning                                                                |
| ----------- | ---------------------------------------------------------------------- |
| `identical` | Byte-identical, or decoded pixels are identical (metadata-only change) |
| `changed`   | Both sides exist; bytes differ and `pixelmatch` found changed pixels   |
| `new`       | Only the after store has the PNG                                       |
| `missing`   | **Removed**: only the before store has the PNG                         |
| `skipped`   | A story in `stories.json` with no screenshot in that project           |

`missing` remains the JSON key in `summary.json` and `index.json`/`manifest` entries for
machine stability; every human-facing surface (report chip, badge, tree dot,
`summary.md`, `ci-summary.mjs` and the CLI log) calls it **Removed**.

`skipped` is derived at **file-base level**: a story is covered if any screenshot id in
the project shares its first path segment (`story-map-editor/Editor` is covered by
`story-map-editor/default`). This intentionally has no false positives at the story-file
level, but it cannot detect a single uncaptured export in a file that captured others.
Mobile therefore lists `story-map-editor/Editor` as skipped, which matches the project
`testIgnore` configuration. Skipped stories are shown as a quiet note and are
not counted as identical/changed/new/removed.

Byte hashes are compared first. Only on a hash mismatch does the command decode both PNGs
and run `pixelmatch` with `threshold: 0.1`; the changed-pixel count and percentage are
recorded. Diff images keep the existing pixelmatch logic. Size mismatches are `changed`
with a reason and no diff image.

### Fingerprint guard

Both `run.json` files are read. If `node`, `playwright`, `platform` or any project viewport
differs, the command prints a warning, marks the report header **"Runs are not directly
comparable"**, and still renders. It also warns when one store has no `run.json`. This is a
warning, not a gate; `--fail-on-diff` only looks at screenshot statuses.

### Output layout

```
report/
├── index.html                     # all CSS/JS inline, manifest inlined as JSON
├── embed.html                     # full-viewport iframe of index.html?embed=1
├── summary.json                   # counts, changed ids, labels/shas, warnings
├── summary.md                     # short PR-comment summary
└── images/
    ├── before/<project>/<id>.png
    ├── after/<project>/<id>.png
    └── diff/<project>/<id>.png    # changed screenshots only
```

Before/after PNGs are **copied** into the report, so `report/` is standalone and can be
opened from `file://` or deployed without `../.screenshots`. `report/` is gitignored.

### Viewer

The viewer is one self-contained page. It has no build step beyond `compare.mjs` and no
network access: CSS, JS, the manifest and every image are inlined or copied locally.

- **Light/dark.** `color-scheme: light dark` plus CSS custom properties. A
  `prefers-color-scheme: light` block overrides the palette; there is no manual toggle.
  Card borders, badges, status dots, the tree, checkerboards and focus rings all use the
  same variables, so both themes stay readable.
- **Header.** Before/after labels (short sha, `-dirty`/`-runN` preserved), totals as
  badges, and the fingerprint warning when present.
- **Filters.** All / Changed / New / Removed / Identical chips plus an id text filter. The
  chips keep global counts; cards, project groups and the tree hide when nothing matches.
- **One flat list.** There are no Changed/Identical/New/Removed sections. Cards render in a
  single sequence grouped only by project (`desktop`, then `mobile`) under a plain project
  heading with a count. Inside a project the order is the `summary.json` entry order, and
  the tree is generated from that same ordered model, so the two cannot diverge.
- **Card collapse.** Every card has its own chevron toggle in the header (a real button with
  `aria-expanded`/`aria-controls`). Click it, or press `Enter` on the selected card, to
  collapse or expand that card only. Changed, New and Removed start expanded; Identical
  starts collapsed. Collapse state is DOM-only, so it survives filtering and search.
  Clicking elsewhere in the header or the body selects the card without toggling it.
- **Cards.** Clicking a card header or body selects it (visible outline). `j`/`k` and the
  arrow keys move selection between visible cards and scroll the selected card into view.
  `1`-`4` change the mode of the selected card only.
- **Per-card modes.** `Side-by-side` (default), `Slider`, `Pixel Diff` and `Fade`. The mode
  buttons live in each card header; the active button is `aria-pressed`.
- **Slider.** A vertical divider and circular drag handle sit on top of the image. Pointer
  capture (`pointerdown`/`pointermove`/`pointerup`, including touch) moves the split
  between 0% and 100%; the before image is clipped on the left and the after image on the
  right. The handle is a focusable `role="slider"` (arrow keys, Home/End) and only accepts
  drags while the card is in Slider mode. Slider mode has no range input.
- **Fade.** The after image is an opacity overlay on the before image. A labelled
  `After opacity` range (`<input type="range" min="0" max="100">`) sits in the card
  controls above the image and is created only while the card is in Fade mode, so other
  modes have no range input in the DOM. It is wired to the same per-card `data-fade` state
  as `h`/`l`; dragging it, using its arrow keys or pressing `h`/`l` updates the range, the
  readout and the after-image opacity together.
- **`h`/`l`.** When the selected card is in Slider or Fade mode, `h` decreases and `l`
  increases the split/opacity by 5 percentage points (clamped 0-100). The clip-path,
  opacity, range value and handle position update immediately. Keys are ignored while the
  search input has focus; the Fade range keeps `h`/`l` working but handles its own arrow
  keys.
- **Tree sidebar.** Projects (`desktop`, `mobile`) contain story-file groups, which contain
  state links (`landscape-list/directory`). It is text-only (no thumbnails); project and
  group levels are `<details>` elements. Links jump to `#<project>/<id>` and the active
  state is highlighted. Each state row carries a small dot in the status colour, and the
  project/group counts are the number of currently visible cards, not totals; groups and
  projects with no visible cards are hidden, so the tree follows the status filter and the
  search.
- **Responsive layout.** At 1000px and wider the tree is a sticky left column. Below 1000px
  it collapses behind a **Contents** button (still present with `?embed=1`) and opens above
  the cards; the page has no horizontal scroll at 720px.
- **Deep links.** `#<project>/<id>` expands the card (and clears the filter if needed),
  scrolls to it and pulses the outline. Selecting a card updates the hash with
  `history.replaceState`.
- **Embed.** `?embed=1` hides the title/run labels, keeps the summary badges and the
  Contents button, and reduces padding for the standalone `embed.html` wrapper. GitHub
  comments cannot inline iframes, so the PR comment links to `embed.html` instead.
- **Accessibility.** Real buttons, per-card `aria-expanded` toggles, `aria-pressed` mode
  buttons, a labelled Fade range, a labelled slider role, status text for the tree dots,
  alt text on every image, visible focus rings, and reduced-motion handling.

## CI workflow (phase 4)

`.github/workflows/visual.yml` runs the suite on `pull_request` to `main`, `push` to `main`
and `workflow_dispatch`. It never gates a pull request: `compare.mjs` is never called with
`--fail-on-diff`, there is no required check, and baseline/deploy/comment failures are
handled without failing the run. The job fails only when the suite (or the comparison
itself) breaks.

Permissions are `contents: read`, `pull-requests: write` and `actions: read`. A
`concurrency` group per PR (`visual-pull_request-<number>`) cancels the previous run when
a new push arrives.

### Baseline strategy

| Event                                          | Baseline                             | Head run                                          | Cache / artifact                                                                      |
| ---------------------------------------------- | ------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `push` to `main`, `workflow_dispatch`          | none                                 | `VISUAL_STORE=<github.sha>`                       | cache key `visual-screenshots-<full sha>`; artifact `visual-<sha>-<run_id>-<attempt>` |
| `pull_request`, cache hit                      | restored `.screenshots/<merge-base>` | `VISUAL_STORE=<github.sha>` (the PR merge commit) | artifact contains the head store and report                                           |
| `pull_request`, no cache, base has the harness | base commit run in a `git worktree`  | same                                              | artifact only; PR runs do not overwrite the cache                                     |
| `pull_request`, no baseline                    | empty `.screenshots/no-baseline`     | same                                              | report still generated                                                                |

The PR baseline is `git merge-base origin/<base_ref> HEAD` (computed after
`fetch-depth: 0` plus an explicit fetch of the base branch). The cache key is exactly
`visual-screenshots-<full base sha>`; caches saved on `main` are visible to PRs that target
`main`. `actions/cache` entries are immutable, so a rerun for the same SHA keeps the first
baseline (the suite is deterministic).

When the cache misses, the workflow checks
`git cat-file -e <base>:playwright.visual.config.ts`. If it exists, it creates a detached
worktree at the base commit, runs `npm ci`, `npx playwright install chromium` and
`VISUAL_STORE=<base> npx playwright test --config playwright.visual.config.ts`, then copies
`.screenshots/<base>` back into the PR workspace. A base run that fails is treated as "no
baseline"; it does not fail the job.

**No-baseline reports do not compare the head against itself.** `compare.mjs` has no
"after only" mode, so the workflow passes the empty `.screenshots/no-baseline` directory as
the before store. The report header reads `no-baseline` and every screenshot is classified
`new`, which is honest; the comment adds an explicit "No baseline" note. The compare command
is still report-only.

Artifacts are named `visual-<full head sha>-<run_id>-<run_attempt>` and contain
`.screenshots` (head plus a fallback baseline, when present) and `report/`, with 14-day
retention. Cache writes happen only outside PR runs.

### Deployment

Each PR gets a **Cloudflare Workers Preview**. `wrangler preview` creates or updates a
Preview under the single `web-app-screenshot-test` Worker:

```bash
npx wrangler@4.171.0 preview --name "pr-<number>" \
  --tag "<head sha>" \
  --message "Visual report for PR #<number> (<head sha>)" \
  --json
```

A Preview exposes two URLs, both read from the `--json` output (defensively: `.preview.urls[0]`
and `.deployment.urls[0]` / `.deployment.url`, with a `*.workers.dev` grep as fallback):

- **Preview URL** — always serves the latest deploy for the PR. The comment links the full
  report and the embed page here.
- **Deployment URL** — immutable for that exact deploy. The comment links it as
  “Report for this commit” and uses it for the inline screenshot, so the image matches the
  summary even after a newer commit deploys.

The report is static assets (`assets.directory: "./report"` in `wrangler.jsonc`); the Worker
has no script or bindings beyond the required empty `previews: {}` block. `wrangler preview`
requires Wrangler >= 4.135.0 (the workflow pins 4.171.0). Previews are public by default and
carry `X-Robots-Tag: noindex` on `workers.dev`. Limits: 100 Previews per Worker on the free
plan (500 paid), 100 deployments per Preview with automatic oldest-first pruning.

**One-time bootstrap.** A per-Worker API token cannot create Workers, so the Worker must
exist before the first Preview deploy. Create it once with an admin/product-scoped token or
locally:

```bash
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npx wrangler@4.171.0 deploy
```

That publishes whatever `report/` exists at the time (an empty directory is fine) to the
Worker's production URL; PR runs only ever create/update Previews. If the Worker was created
by `wrangler deploy` from this config, its production version is that placeholder.

Required repository secrets:

| Secret                  | Purpose                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | **Account-owned** API token with the Workers role **Editor** scoped to **Individual Workers → `web-app-screenshot-test`** |
| `CLOUDFLARE_ACCOUNT_ID` | Account that owns the Worker                                                                                            |

The per-Worker scope is why the workflow moved off Cloudflare Pages: Pages tokens only have
account-wide “Cloudflare Pages: Edit”, with no per-project filter, so a leaked token could
touch every Pages project. Workers supports resource-level roles for API tokens; with the
token scoped to one Worker, Wrangler can only act on that Worker. Create the token under
**Manage Account → Account API Tokens** (account-owned; the `wrangler login` OAuth flow does
not support granular permissions). Some accounts still report
`com.cloudflare.edge.worker.script is not a supported resource type` when selecting an
individual Worker, and creating a per-Worker token may require a Super Administrator; if
that happens, fall back to Workers product **Editor** and note it here.

Deploy runs only when `CLOUDFLARE_API_TOKEN` is set. A non-secret `HAS_CLOUDFLARE_TOKEN` job
env makes the condition usable in a step-level `if:`; the credentials themselves are scoped
to the deploy step, so the Playwright suite (which runs PR code) never sees them. Fork PRs
have no secrets: they run the suite and upload the artifact, but skip deploy **and** comment.
Deploy and comment steps are `continue-on-error`, so a Cloudflare outage cannot turn a visual
report into a failing PR check.

### Preview cleanup

`pull_request: closed` (merge or abandon) runs a `cleanup` job that deletes the PR's Preview
and every deployment in it:

```bash
npx wrangler@4.171.0 preview delete --name "pr-<number>" --skip-confirmation
```

It is best-effort: a missing Preview (the PR never deployed) or a read-only token logs a
warning and leaves the job green. Cloudflare also prunes automatically — Previews beyond the
per-Worker limit and deployments beyond 100 per Preview are deleted oldest-first — so the
explicit delete is hygiene, not a hard requirement.

Because the workflow uses `on.pull_request.types`, `closed` had to be added explicitly (the
default types are `opened`, `synchronize`, `reopened`); the main `visual` job is gated on
`action != 'closed'` so a close does not run the suite again.

### PR comment

`scripts/visual/ci-summary.mjs` turns `report/summary.json` into the comment body. The first
line is the hidden marker `<!-- visual-report -->`. `actions/github-script` pages through
the PR's issue comments, finds the previous bot comment containing the marker, and updates
it with `issues.updateComment` (or creates one with `issues.createComment` on the first
run). This is a normal conversation comment, not a diff review comment: the phase 4 sketch
mentioned `pulls.listReviewComments`/`updateReviewComment`, but those APIs only address
comments attached to files/lines and cannot host the summary. The issue-comment APIs are the
correct equivalent.

The comment contains:

- the summary table (identical/changed/new/removed per project and total), skipped stories,
  and a collapsible list of changed screenshot ids with pixel counts and percentages;
- a link to the hosted report, a link labelled **Open embedded preview**, and the workflow
  run;
- a "No baseline" callout when applicable, plus the existing fingerprint warning when the
  runs are not directly comparable;
- when the deployment is public and at least one screenshot changed, one markdown image of
  the first changed screenshot (`/images/after/<project>/<id>.png`) so the comment shows a
  visual without leaving GitHub.

**GitHub sanitizes `<iframe>` out of comments**, so the comment cannot inline the viewer.
That is why the report ships `embed.html`, which wraps `index.html?embed=1` in a
full-viewport iframe; the comment links to that page instead. The embedded report was
re-verified at 720px wide (no horizontal scroll, no broken images).

When no Cloudflare credentials are configured (or the deploy fails), the comment is still
posted for same-repository PRs with a note that the report is in the workflow artifact. Fork
PRs are skipped entirely because their `GITHUB_TOKEN` is read-only.

## Adding a story

A story is any named export in `visual/stories/*.story.tsx`; its id is
`<file-base>/<ExportName>` (`visual/stories/landscape-view.story.tsx` →
`landscape-view/View`).

```tsx
// visual/stories/example.story.tsx
import { useState } from 'react';
import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import rules from 'terraso-web-client/permissions/rules';

import theme from 'terraso-web-client/theme';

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
    store: {
      storyMap: {
        /* preloaded slice */
      },
    },
  },
  empty: {
    props: { scenario: 'empty' },
    api: { StoryMapForm: { storyMap: null } },
  },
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

| Helper                             | Use                                                                                    |
| ---------------------------------- | -------------------------------------------------------------------------------------- |
| `useVisualReady(ready = true)`     | After `ready`, waits `document.fonts.ready` + 2 rAFs, then sets `[data-visual-ready]`. |
| `<MapReady onReady={() => ...} />` | Rendered inside `<Map>`; waits for style/sources/tiles (20s cap) and calls `onReady`.  |
| `useSelectorReady(selector)`       | Signals ready automatically when `selector(state)` is truthy (data-fetching pages).    |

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
`document.fonts.ready`, then two animation frames, then `settle(page)`, then screenshots
with `{ animations: 'disabled', caret: 'hide' }`.

### Map registry (stories that render their own map)

`StoryMap`, `LandscapeView`, `LandscapeList` and `Visualization` render `<Map>` internally,
so `<MapReady>` (which must be a child of `<Map>`) is unreachable. `visual/fixtures/mapRegistry.ts`
is installed once from `gallery.tsx` and replaces `mapboxgl.Map` with a `Proxy` whose
`construct` trap registers each instance in a `Set` exposed as `window.__visualMaps`; it
removes the instance when `remove()` is called. A Proxy is used instead of a subclass so
mapbox internals, statics and `instanceof` are untouched.

`visual/fixtures/maps.ts` gives the Node side of the harness:

| Helper                      | Use                                                                                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `waitForMapsIdle(page)`     | Polls every registered map until `isStyleLoaded() && loaded() && areTilesLoaded() && !isMoving()` and every style source is loaded (20s cap). A second 100ms re-check prevents declaring ready before React effects add app sources. No-op when no map exists. |
| `waitForLayoutStable(page)` | Samples document + element scroll positions for 4 unchanged frames (5s cap) so `scrollIntoView({ behavior: 'smooth' })` interaction states do not get captured mid-scroll.                                                                                     |
| `settle(page)`              | `waitForLayoutStable` then `waitForMapsIdle`. `shot()` calls it before every capture.                                                                                                                                                                          |

The 20s timeout error prints each map's style/loaded/tiles/moving flags and per-source
loaded state. `<MapReady>` remains exported for stories that render `<Map>` directly (no
catalogue story does today; they all use the map registry).

### Story map interactions

The editor spec drives the real UI, not a special fixture: it clicks a chapter in the
sidebar (smooth scroll + camera fly), opens the chapter's `Add media` dialog, closes it,
and toggles `Preview draft`. `shot()` settles layout and maps after each interaction, so
the chapter camera transition and the preview's fresh map are finished before capture.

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

The `router` prop remains available for stories that need a specific location; the old
`__smoke/Router` self-test story was removed in phase 5, so the screenshot catalogue now
contains only app stories.

## Projects

`playwright.visual.config.ts` has two projects:

| Project   | Browser/config            | Tests                                                                |
| --------- | ------------------------- | -------------------------------------------------------------------- |
| `desktop` | Chromium, 1440×900, DPR 1 | every area spec, the editor and the enumeration test                 |
| `mobile`  | `devices['Pixel 7']`      | every area spec; `editor.spec.ts`/`story-map-editor.spec.ts` ignored |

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

| Pattern                        | Behaviour                                                                                                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `**/*` (guard)                 | Anything whose origin is not `http://localhost:4173` is aborted and logged as `[visual] BLOCKED non-local request: <url>`. `data:`/`blob:`/`about:` are allowed.                                 |
| `https://api.mapbox.com/**`    | `/styles/v1/...` is fulfilled with `visual/public/map/style.json`; the mapbox terrain DEM TileJSON (`/v4/mapbox.mapbox-terrain-dem-v1[.json]`) is fulfilled locally; everything else is aborted. |
| `https://events.mapbox.com/**` | aborted.                                                                                                                                                                                         |
| `**/map/glyphs/**`             | fulfilled with `visual/fixtures/map/glyphs-0-255.pbf` (`application/x-protobuf`).                                                                                                                |
| `**/landscape/*.jpg`           | fulfilled from the repo's `public/landscape/` (the gallery's Vite root is `visual/`, so the app's public assets are not copied into `build-visual/`).                                            |

Playwright resolves routes last-registered-first, so the guard is registered first and the
specific routes win. Tests assert `blockedRequests` is empty, so an accidental external
request fails the test _and_ prints the URL.

## Determinism

Verified: two phase 5 runs of the same tree produced byte-identical PNGs
(`visual:compare` → `0 changed`) across the then 21 screenshots (14 desktop + 7 mobile),
including maps, clusters, glyph labels, the low-zoom globe and the editor interaction
states. Two phase 6 runs of the 20-screenshot catalogue (13 desktop + 7 mobile) matched
19/20; the only difference was `mobile/story-map-viewer/viewer`, where 2 of 2,382,564
pixels differed (map rasterization noise). The compare report correctly classifies that
as `changed`; treat map captures as deterministic in layout, not necessarily bit-exact.

What makes it deterministic:

- fixed viewports (`desktop` 1440×900 DPR 1; `mobile` Pixel 7), `locale: en-US`,
  `timezoneId: UTC`
- `--use-gl=angle --use-angle=swiftshader` (software WebGL, no GPU variance)
- all network intercepted; no real tiles, fonts, telemetry or analytics
- mapbox telemetry and the map-sessions request disabled via `mapboxgl.config.EVENTS_URL`
- map `projection="mercator"` (the app default is `globe`, which is animation/fog-heavy)
- mapbox logo hidden with CSS; `attributionControl={false}`; `interactive={false}`
- screenshots taken after readiness, `document.fonts.ready`, two rAFs, layout stability
  and every registered map reporting idle
- self-hosted Lato; no Google Fonts link in `visual/index.html`
- a flat locally served DEM tile, so missed terrain requests cannot vary the pixels
- `scrollIntoView` smooth scrolling is waited out by `waitForLayoutStable` rather than
  relying on CSS (the determinism stylesheet cannot disable native smooth scroll)
- `visual/gallery.tsx` injects an `!important` stylesheet at module load: no animations or
  transitions, transparent caret and `::selection`, hidden scrollbars, `color-scheme:
light`
- `html`, `body`, `#root` fill the viewport with no body margin (`#root` min-height 100%)
- fixture timestamps use `Date.now()` offsets (`daysAgo`), never dates that cross a
  relative-label boundary between runs

**`page.clock` is deliberately not installed.** It mocks `requestAnimationFrame`, which
stalls mapbox's render loop; map stories never become ready and the test times out.

## Assets

| Asset                           | Source                                                                                                          | Why                                                                                                                                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `land.geojson`                  | `world-atlas@3` `land-110m.json` (TopoJSON) converted with `topojson-client`, coordinates rounded to 4 decimals | Small, well-known, no runtime download. Regenerated by `npm run visual:fixtures`.                                                                                                                                                           |
| `graticule-5/30.geojson`        | generated procedurally                                                                                          | Cheap geographic texture that makes map translations obvious in diffs without any tiles.                                                                                                                                                    |
| `style.json`                    | hand-written, served from `visual/public/map/`                                                                  | Version 8, `/map/glyphs/{fontstack}/{range}.pbf`, zoom-interpolated 5° graticule opacity (0 at z3 → 0.35 at z6).                                                                                                                            |
| `terrain.png`                   | generated by `npm run visual:fixtures` (pngjs)                                                                  | Flat 256×256 DEM tile for the terrain source that `Map` adds unless `disableElevation` is set. Flat at pitch 0, deterministic, never leaves localhost.                                                                                      |
| `fixtures/map/glyphs-0-255.pbf` | `https://demotiles.maplibre.org/font/Noto%20Sans%20Regular/0-255.pbf` (76 KB)                                   | The documented `Open Sans Regular` path on demotiles 404s; `Noto Sans Regular` is served and is a real Latin range PBF, so symbol layers/text shaping are genuinely exercised. The style's `text-font` is `["Noto Sans Regular"]` to match. |
| Fonts (UI)                      | `@fontsource/lato` 400 + 700, imported in `visual/gallery.tsx`                                                  | Lato ships no 500 weight, so 400/700 are the ones imported (the app CSS also asks for 500 — the browser synthesizes/falls back, deterministically).                                                                                         |
| Fonts (icons)                   | none                                                                                                            | `grep -rn "material-icons\|Material Icons" src` finds no ligature usage; `@mui/icons-material` renders SVGs. The app's `index.html` loads Google's Material Icons, but the gallery deliberately does not.                                   |

Glyph PBFs are served through the Playwright fixture rather than Vite's `public/` because
fontstack names contain spaces and commas, which makes a static path fragile.

## Decisions and deviations

- **MapReady is stricter than `loaded() && areTilesLoaded()`.** `mapbox` can report both
  true before GeoJSON sources have painted (the screenshot then shows only the background
  layer), so `MapReady` also requires `isStyleLoaded()` and `isSourceLoaded()` for every
  style source, retries on `idle` with `triggerRepaint()`, and has a 20s cap. This is the
  same shape as the phase 0 story-local check, moved into a helper.
- **Map props must be stable.** `Map.jsx`'s creation effect depends on `center` (and
  `initialLocation`) by identity. The readiness state update re-renders the story; with an
  inline `center` array the map is torn down and recreated just before capture. Map stories
  memoize `center`; this is documented above as a rule for phase 2 map stories. (The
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
  mobile-only/desktop-only stories are handled by the project `testIgnore`.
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
- **No harness self-test story is in the catalogue.** The phase 1 `__smoke/Router` story
  and `tests/visual/smoke.spec.ts` were removed in phase 5; the routing seam remains but
  the catalogue is app stories only.

### Phase 2 decisions

- **Map registry uses a Proxy, not a subclass.** `Map.jsx` calls `new mapboxgl.Map(...)`
  through the module default export. Replacing that property with a `Proxy` whose
  `construct` trap delegates to the original class keeps mapbox internals, statics and
  `instanceof` intact. The registry is installed once from `gallery.tsx`, cleared on
  mount/unmount, and removed per map in the wrapped `remove()`.
- **`waitForMapsIdle` also waits for `!isMoving()` and re-checks once after 100ms.**
  StoryMap's chapter/title transitions use `flyTo`; `loaded()`/`areTilesLoaded()` do not
  imply the camera stopped. React effects add app sources just after the map's own `load`,
  so a single ready snapshot could otherwise be taken too early.
- **The mapbox terrain DEM is stubbed.** `Map` adds `mapbox-dem` unless
  `disableElevation` is set, and neither `StoryMap` nor `LandscapeListMap` sets it. An
  empty TileJSON made mapbox throw in `raster-dem.loadTile`, so the fixture serves a real
  TileJSON with one local, flat PNG tile for every z/x/y.
- **App public assets are routed from the repo `public/` directory.** The gallery root is
  `visual/`, so `/landscape/urban.jpg` would 404 in `build-visual/`. The Playwright fixture
  serves the repo copy instead of duplicating binaries under `visual/public/`.
- **`operationName()` coerces codegen documents.** GraphQL documents are
  `TypedDocumentString` instances (a `String` subclass), so the phase 1 `typeof ===
'string'` check classified every real operation as `anonymous` and fixtures never
  matched. `String(query)` fixes the lookup; the unit shape was previously untested because
  no phase 1 story performed API I/O.
- **`visualization/Visualization` uses `VisualizationContext.Provider`, not the page-level
  `VisualizationContextProvider`.** The direct component requires a context but has no
  props; the page-level provider asynchronously reads a data-entry file. The story supplies
  the same spreadsheet `fileContext` + config shape as `Visualization.test.jsx`, with
  coordinates inside a viewport so the marker layer is visible. This keeps the real
  `Visualization` → `GeoJsonSource` → `MapboxLayer` path.
- **`landscape-form/Form` renders `ProfileStep`, not `ProfileUpdate`.** `ProfileStep` is the
  static-prop form (area types, taxonomy autocompletes, population, actions) while
  `ProfileUpdate` only adds route/redux wiring, two fetches and loaders. Rendering the step
  keeps the story a deterministic form render; the full MUI field set is covered.
- **The editor spec is named `story-map-editor.spec.ts`**, so the mobile project's existing
  `**/editor.spec.ts` ignore did not apply; `testIgnore` now lists both patterns.
- **The editor scenarios live in `defineScenarios`** even though they only select a
  module-scoped config: `default` (three chapters, one with media), `long-content` (long
  title/subtitle + long chapter copy) and `no-chapters` (title sidebar only).
- **No app code changed in phase 2.** All differences are harness-side: registry, network
  stubs, fixture coercion, stories/specs, config ignore and the generated terrain asset.
- **`xlsx` has a local module shim** (`visual/types/xlsx.d.ts`): its package `exports` do
  not expose the shipped types under `moduleResolution: bundler`, and the visualization
  story needs `aoa_to_sheet` for the test's spreadsheet fixture.

### Phase 3 decisions

- **Report is report-only by default.** `--fail-on-diff` is opt-in so a comparison can be
  published from a PR without turning every pixel change into a failed job.
- **The report copies its images instead of linking to `.screenshots`.** This makes the
  directory deployable as a static artifact, including from `file://`; the cost is roughly
  double the PNG bytes on disk. Diff images are still generated only for changed ids.
- **The manifest is inlined into the HTML.** All CSS/JS is inline too, with no external
  fonts, scripts or requests. `summary.json` is the machine-readable copy; the inlined
  manifest is what the viewer uses so the page needs no fetch.
- **Image dimensions are read from the PNG IHDR** and emitted as `width`/`height`
  attributes. This reserves layout space before images decode and keeps deep-link scrolling
  from racing image load.
- **The slider keeps before on the left and after on the right.** Both images get a
  `clip-path` at the divider: before is clipped on its right edge and after on its left.
  This preserves the original reading direction while the handle moves from 0% to 100%.
- **Phase 3 kept collapse at the status-section level.** Phase 6 moved it onto the
  individual card (see below): every card has its own chevron, Identical cards start
  collapsed, and Changed/New/Removed start expanded because they are the review targets.
- **Skipped detection is file-level.** It is deliberately conservative (see above); a
  screenshot missing from a file that captured at least one other state is reported by the
  normal per-id statuses, not as `skipped`.
- **The header warning is a warning.** It does not change the exit code; `summary.json`
  records `comparable` and `fingerprintDifferences` for downstream automation.

### Phase 4 decisions (superseded by phase 7)

- **Originally Cloudflare Pages, now Workers Previews.** Pages was chosen because it worked
  on the first deploy without bootstrapping a Worker. It was replaced in phase 7 because
  Pages tokens cannot be scoped to a single project, while Workers supports per-Worker API
  token roles. See “Phase 7 decisions”.
- **The baseline is best-effort, never a gate.** A cache miss triggers a base worktree run
  only when the base commit contains `playwright.visual.config.ts`; any base failure falls
  back to a no-baseline report. Baseline failures never fail the visual job.
- **No baseline = empty store, not self-comparison.** Passing `.screenshots/no-baseline` to
  `compare.mjs` produces a standalone report with only "after" images and every screenshot
  marked `new`. Comparing the head against itself would report a misleading all-identical
  run.
- **The comment is generated from `summary.json`, not `summary.md`.** `ci-summary.mjs` needs
  the structured changed list for the collapsible list, the first-image URL and the hidden
  marker; `summary.md` remains a convenient human-readable artifact.
- **Top-level issue comments, not review comments.** `pulls.listReviewComments` and
  `pulls.updateReviewComment` only address file/line review comments. The summary is a
  conversation comment, so the workflow uses `issues.listComments`,
  `issues.updateComment` and `issues.createComment`; the marker-based upsert behaves the
  same way the sketch intended.
- **Fork PRs never see secrets.** `pull_request` (not `pull_request_target`) keeps the
  workflow safe: forks run the suite and upload the artifact, while deploy/comment are
  skipped. Same-repository PRs without Cloudflare credentials still get the summary comment
  with an artifact note.
- **Deploy, cache-save and comment are non-fatal.** They use `continue-on-error` so a
  Cloudflare/cache/API outage cannot turn a pixel change (or a report) into a red required
  check. The suite and comparison remain the only failure sources.
- **`embed.html` is part of the report contract.** It wraps `index.html?embed=1` in a
  full-viewport iframe, so the comment can link to a GitHub-friendly page; GitHub strips
  inline iframes from comments.

### Phase 5 decisions

- **Light/dark is automatic, not a toggle.** `color-scheme: light dark` plus one
  `prefers-color-scheme: light` variable block keeps the report self-contained and avoids
  persisting a theme choice. Every component uses the variables rather than hard-coded
  dark colors.
- **The viewer was organised by status in phase 5.** Changed/Identical/New/Removed were
  separate collapsible sections. Phase 6 removed them in favour of a flat project-ordered
  list with per-card collapse; the status filters, badges and tree dots remain.
- **`missing` stays the JSON key.** The user-facing label is **Removed** in the report,
  `summary.md`, `ci-summary.mjs`, the CLI and this README. Renaming the JSON key would
  break caches and downstream consumers for a cosmetic change.
- **Card collapse state is DOM-only.** Filtering only toggles `hidden` on cards; it never
  re-renders the card HTML, so a collapsed card stays collapsed while the filter changes.
  Deep links and tree links explicitly expand the target card.
- **The tree is text-only and `<details>`-based.** Projects and groups collapse natively;
  state links are anchors with `data-tree-key`. Phase 6 renders the tree from the same
  ordered model as the cards, so it cannot drift from the content.
- **The slider is a real `role="slider"` on the handle, not a range input.** Pointer
  capture on the frame makes touch and mouse behave the same; keyboard focus lives on the
  circular handle. The handle only reacts in Slider mode, and the stage is `display: none`
  in the other modes. Fade uses a labelled range instead (phase 6).
- **`h`/`l` are relative adjustments, not absolute values.** They move the selected card's
  split/opacity by 5 percentage points and clamp; the handle's arrow keys/Home/End provide
  the accessible alternative. Both update the same per-card `data-split`/`data-fade`
  state, so switching modes preserves the adjustment.
- **The tree collapses behind a Contents button below 1000px.** A button (not an overlay)
  keeps the 720px embedded layout free of horizontal scroll, and the button stays in the
  toolbar when `?embed=1` hides the page title.
- **The story-map visual fixtures use a globe at a low zoom.** `story-map-globe.ts` owns
  three shared positions (title, Americas, Africa/Europe) with broad bounds; the viewer and
  editor override `createTestStoryMapConfig()` with `projection: 'globe'` instead of
  touching `src/tests/data/storyMap.ts`. The wide bounds stop `fitBounds` from cropping the
  curvature back to a continental view. The landscape view/list maps stay local because
  they show a specific landscape boundary.

### Phase 6 decisions

- **Status buckets are gone; the card is the collapse unit.** The main list is a flat
  sequence grouped only by project (`desktop`, then `mobile`) with a plain heading and a
  count. Status is still expressed by the badge, the header dot, the tree dot and the
  filters, so nothing is lost; the list now follows the review order of `summary.json`
  instead of re-sorting cards into four sections. Collapsed cards shrink to a single header
  row, so a clean all-identical run stays as quiet as the old collapsed Identical section.
- **Collapse defaults are per card, not per section.** Changed, New and Removed cards start
  expanded and Identical cards start collapsed. Because the state lives on the card, a
  reviewer can tuck away one reviewed identical card while leaving other identical cards
  open, which the section model could not express.
- **The header button is the collapse control, not the whole header.** Clicking the
  chevron + id toggles that card and selects it (selection is additive, so it never
  deselects). Clicking blank header space or the image body only selects, so the card head
  remains the selection target and a click near the chevron cannot silently hide the card.
  `Enter` toggles the selected card only, and is ignored when focus is on a button, link,
  input or the slider handle to avoid a double toggle from the native button click.
- **Cards and the tree share one ordered model.** `manifest.projects` order is ranked
  desktop → mobile (manifest order within each project), entries keep the `summary.json`
  order, and groups/states are first-seen, never alphabetical. The tree is emitted from the
  same model, so "tree order equals card order" is structural rather than a second sort.
- **Tree counts are visible counts.** Project and group counts are recomputed on every
  filter/search from the cards that are actually shown; groups and projects with zero
  visible cards are hidden. The header totals and filter chips stay global totals because
  they describe the run, not the current view. Project headings use the visible count too,
  so the heading and its tree counterpart always agree.
- **Tree dots reuse the status variables.** Each state row gets a 7px dot coloured with the
  same `--changed`/`--new`/`--missing`/`--identical` variables as the card header dots and
  the badge accents (red/blue/amber/green) in both themes. The status name is also present
  as visually hidden text so the dot is not the only signal.
- **Fade gets a real range again, and only in Fade mode.** The `After opacity` input is
  created when a card enters Fade mode and removed when it leaves, which keeps the card in
  Slider mode completely free of range inputs (the handle remains the only control). The
  input, the readout, `h`/`l` and the after image all read/write the same `data-fade` state;
  the input's native arrow keys work while it is focused, and `h`/`l` still work there.
  The old on-image percentage pill was dropped because the range now shows the value; the
  before/after corner tags stay.
- **`spike/Map` was retired.** It was the phase 0 `<MapReady>` proof, superseded by the
  viewer/editor/landscape stories and the map registry. Removing it leaves 6 stories and
  **20 screenshots (13 desktop + 7 mobile)**, drops `spike.spec.ts` from the mobile
  `testIgnore` list, and removes it from the catalogue/docs. `MapReady` stays exported for
  future stories that render `<Map>` directly, but no catalogue story needs it.
- **`npx tsc --noEmit` and `npm run lint-js` stay green.** The deletion and report rewrite
  are covered by the typechecked `visual/`/`tests/visual/` trees; the inline viewer JS
  remains plain ES5 in a `String.raw` template and is checked with `node --check` during
  development.

## Known gaps

1. **API fixtures are hand-written**, not recorded/replayed from a backend. A recorder that
   serialises GraphQL operations into `visual/fixtures/data/` is still a possible phase 3.
2. **Enumeration mounts each story with no props**, so a story that requires a prop or
   scenario to render must default safely.
3. **The compare report eagerly copies every before/after PNG.** That is fine for the
   current 20-screen catalogue (a few MB), but a much larger suite may want deduplication
   or on-demand image loading.
4. **Skipped detection is file-level**, so a story export added to an already-captured file
   is not flagged until it gets a screenshot id.
5. **`vite build` for the gallery emits one ~5 MB chunk** (the whole app graph). That is
   acceptable at this story count; chunking/reuse is deferred.
6. **Map screenshots depend on the offline style fixture**, so they prove layout, layers,
   labels, clusters and camera state, not satellite imagery.

### Phase 7 decisions

- **Workers Previews instead of Pages.** `wrangler preview --name pr-<number>` gives a
  stable Preview URL plus an immutable Deployment URL per deploy, which is exactly the
  per-PR/per-commit split the workflow needed. `wrangler preview delete` is a one-command
  cleanup on `pull_request: closed`, replacing the Pages API pagination/delete loop.
  Previews also auto-prune deployments (100 per Preview, oldest first).
- **Per-Worker API token.** Workers supports resource-level roles for account-owned API
  tokens; Pages only has account-wide `Cloudflare Pages: Edit`. The workflow token is
  scoped to the individual `web-app-screenshot-test` Worker, so it cannot touch other Workers
  (and cannot touch Pages or other products at all).
- **One-time bootstrap is unavoidable.** Per-Worker tokens cannot create Workers, so the
  Worker must be created once with `wrangler deploy` and an admin/product-scoped token (or
  locally). After that, every PR run uses the scoped token and `wrangler preview`.
- **Two URLs in the comment.** The Preview URL (latest) carries the report and embed links;
  the Deployment URL carries “Report for this commit” and the inline screenshot, so the
  image cannot drift ahead of the summary after a new push.
- **Version aliases were not used.** Cloudflare's docs now recommend Previews over
  `versions upload --preview-alias` for branch/PR work; aliases share production resources
  and die with version retention.
