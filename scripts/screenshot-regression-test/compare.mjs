#!/usr/bin/env node
/*
 * Compares two screenshot stores and emits a standalone HTML report.
 *
 *   node scripts/screenshot-regression-test/compare.mjs <dirA> <dirB> [--out report] [--fail-on-diff]
 *
 * <dirA> and <dirB> are store directories, e.g.
 *   .screenshots/<sha>-run1 .screenshots/<sha>-run2
 *
 * The report is self-contained: before/after PNGs and diff images are copied
 * into <out>/images, and all CSS/JS is inlined into <out>/index.html. It is
 * report-only by default (exit 0); pass --fail-on-diff to exit 1 when any
 * screenshot changed, was added or was removed.
 */
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { renderReportHtml } from './report.mjs';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;

const USAGE =
  'Usage: node scripts/screenshot-regression-test/compare.mjs <dirA> <dirB> [--out report] [--fail-on-diff]';

const STATUS_KEYS = ['identical', 'changed', 'new', 'missing'];

// `missing` stays the machine-readable key; the report and CLI call it Removed.
const STATUS_LABELS = {
  identical: 'Identical',
  changed: 'Changed',
  new: 'New',
  missing: 'Removed',
};

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

const toPosix = value => value.split(path.sep).join('/');

const relativeUrl = (fromDir, target) =>
  encodeURI(toPosix(path.relative(fromDir, target)));

const formatInt = value => Number(value).toLocaleString('en-US');

const formatPercent = value => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'n/a';
  }
  if (value > 0 && value < 0.01) {
    return '<0.01%';
  }
  return `${value.toFixed(2)}%`;
};

class UsageError extends Error {}

// --------------------------------------------------------------- arguments

const parseArgs = argv => {
  const positional = [];
  let out = 'report';
  let failOnDiff = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--out') {
      if (index + 1 >= argv.length) {
        throw new UsageError('--out requires a directory argument');
      }
      out = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--out=')) {
      out = arg.slice('--out='.length);
    } else if (arg === '--fail-on-diff') {
      failOnDiff = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith('-')) {
      throw new UsageError(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length !== 2) {
    throw new UsageError('Expected exactly two store directories');
  }

  return {
    dirA: path.resolve(positional[0]),
    dirB: path.resolve(positional[1]),
    out: path.resolve(out),
    failOnDiff,
  };
};

const assertDirectory = async dir => {
  try {
    const info = await stat(dir);
    if (!info.isDirectory()) {
      throw new Error('not a directory');
    }
  } catch {
    throw new UsageError(`Store directory not found: ${dir}`);
  }
};

const overlaps = (first, second) =>
  first === second ||
  first.startsWith(`${second}${path.sep}`) ||
  second.startsWith(`${first}${path.sep}`);

// ----------------------------------------------------------------- reading

const readJson = async file => {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
};

const isFile = async file => {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
};

// Reads the PNG IHDR so cards can reserve space before images load.
const pngDimensions = buffer => {
  if (
    buffer.length < 24 ||
    buffer.readUInt32BE(12) !== 0x49484452 // 'IHDR'
  ) {
    return null;
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
};

const walkPngs = async (root, prefix = '') => {
  const found = new Map();
  let entries;
  try {
    entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return found;
    }
    throw error;
  }

  for (const entry of entries) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) {
      const nested = await walkPngs(root, relative);
      nested.forEach((value, key) => found.set(key, value));
    } else if (entry.name.toLowerCase().endsWith('.png')) {
      found.set(relative, path.join(root, relative));
    }
  }
  return found;
};

const listProjectDirs = async root => {
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name);
  } catch {
    return [];
  }
};

const loadProject = async (root, project) => {
  const dir = path.join(root, project);
  const entries = new Map();
  const index = await readJson(path.join(dir, 'index.json'));

  if (index && Array.isArray(index.entries)) {
    for (const item of index.entries) {
      if (!item || typeof item.id !== 'string') {
        continue;
      }
      const relativeFile =
        typeof item.file === 'string' ? item.file : `${item.id}.png`;
      const file = path.join(dir, relativeFile);
      if (await isFile(file)) {
        entries.set(item.id, file);
      }
    }
  }

  const files = await walkPngs(dir);
  for (const [relative, file] of files) {
    const id = toPosix(relative).replace(/\.png$/i, '');
    if (!entries.has(id)) {
      entries.set(id, file);
    }
  }

  return {
    entries,
    hasIndex: Boolean(index && Array.isArray(index.entries)),
  };
};

const sortProjectNames = names => {
  const rank = name => (name === 'desktop' ? 0 : name === 'mobile' ? 1 : 2);
  return [...names].sort((first, second) => {
    const difference = rank(first) - rank(second);
    return difference !== 0 ? difference : first.localeCompare(second);
  });
};

// ------------------------------------------------------------ run metadata

const runLabel = (run, dir) => {
  const store = run?.store || path.basename(dir);
  const sha = /^([0-9a-f]{40})(.*)$/i.exec(store);
  if (sha) {
    return `${sha[1].slice(0, 8)}${sha[2]}`;
  }
  if (run?.gitSha) {
    let suffix = '';
    if (run.dirty) {
      suffix += '-dirty';
    }
    if (run.SCREENSHOT_REGRESSION_TEST_RUN) {
      suffix += `-run${run.SCREENSHOT_REGRESSION_TEST_RUN}`;
    }
    return `${String(run.gitSha).slice(0, 8)}${suffix}`;
  }
  return store.length > 28 ? `${store.slice(0, 8)}...` : store;
};

const runInfo = (dir, run) => ({
  label: runLabel(run, dir),
  sha: run?.gitSha ?? null,
  store: run?.store ?? path.basename(dir),
  dirty: run?.dirty ?? null,
  screenshotRegressionTestRun: run?.SCREENSHOT_REGRESSION_TEST_RUN ?? null,
});

const formatViewport = viewport =>
  viewport && Number.isFinite(viewport.width)
    ? `${viewport.width}x${viewport.height}`
    : 'unknown';

const viewportKey = run => {
  const projects = run?.projects ?? {};
  return Object.keys(projects)
    .sort()
    .map(project => `${project} ${formatViewport(projects[project])}`)
    .join(', ');
};

const compareRuns = (runA, runB, labelA, labelB) => {
  const differences = [];
  if (!runA || !runB) {
    differences.push(`run.json missing for ${!runA ? labelA : labelB}`);
  }

  const fields = [
    ['node', run => run?.node],
    ['playwright', run => run?.playwright],
    ['platform', run => run?.platform],
    ['viewports', viewportKey],
  ];

  for (const [name, value] of fields) {
    const first = runA ? value(runA) : undefined;
    const second = runB ? value(runB) : undefined;
    if (first !== undefined && second !== undefined && first !== second) {
      differences.push(`${name}: ${first} vs ${second}`);
    }
  }

  return differences;
};

// ----------------------------------------------------------- image compare

const diffPngs = async (bufferA, bufferB, diffFile) => {
  const imageA = PNG.sync.read(bufferA);
  const imageB = PNG.sync.read(bufferB);

  if (imageA.width !== imageB.width || imageA.height !== imageB.height) {
    return {
      status: 'changed',
      pixels: null,
      percent: null,
      widthA: imageA.width,
      heightA: imageA.height,
      widthB: imageB.width,
      heightB: imageB.height,
      reason: `size ${imageA.width}x${imageA.height} vs ${imageB.width}x${imageB.height}`,
      diffFile: null,
    };
  }

  const diff = new PNG({ width: imageA.width, height: imageA.height });
  const pixels = pixelmatch(
    imageA.data,
    imageB.data,
    diff.data,
    imageA.width,
    imageA.height,
    { threshold: 0.1 }
  );
  const total = imageA.width * imageA.height;
  const percent = (pixels / total) * 100;

  if (pixels === 0) {
    return {
      status: 'identical',
      pixels,
      percent,
      widthA: imageA.width,
      heightA: imageA.height,
      widthB: imageB.width,
      heightB: imageB.height,
      reason: 'PNG bytes differ but pixels are identical',
      diffFile: null,
    };
  }

  await mkdir(path.dirname(diffFile), { recursive: true });
  await writeFile(diffFile, PNG.sync.write(diff));
  return {
    status: 'changed',
    pixels,
    percent,
    widthA: imageA.width,
    heightA: imageA.height,
    widthB: imageB.width,
    heightB: imageB.height,
    reason: `${formatInt(pixels)} of ${formatInt(total)} pixels differ`,
    diffFile,
  };
};

const safeImageId = id =>
  id
    .split('/')
    .filter(part => part && part !== '.' && part !== '..')
    .join('/') || 'screenshot';

const copyScreenshot = async (src, reportDir, kind, project, id) => {
  const dest = path.join(
    reportDir,
    'images',
    kind,
    project,
    `${safeImageId(id)}.png`
  );
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(src, dest);
  return relativeUrl(reportDir, dest);
};

// ------------------------------------------------------------- comparison

const compareStores = async ({ dirA, dirB, out }) => {
  const [runA, runB] = await Promise.all([
    readJson(path.join(dirA, 'run.json')),
    readJson(path.join(dirB, 'run.json')),
  ]);
  const [storiesA, storiesB, dirsA, dirsB] = await Promise.all([
    readJson(path.join(dirA, 'stories.json')),
    readJson(path.join(dirB, 'stories.json')),
    listProjectDirs(dirA),
    listProjectDirs(dirB),
  ]);

  const stories = [
    ...new Set([
      ...(Array.isArray(storiesA) ? storiesA : []),
      ...(Array.isArray(storiesB) ? storiesB : []),
    ]),
  ].sort();

  const projectNames = sortProjectNames([
    ...new Set([
      ...Object.keys(runA?.projects ?? {}),
      ...Object.keys(runB?.projects ?? {}),
      ...dirsA,
      ...dirsB,
    ]),
  ]);

  const reportDir = out;
  await assertDirectory(dirA);
  await assertDirectory(dirB);
  if (overlaps(reportDir, dirA) || overlaps(reportDir, dirB)) {
    throw new UsageError(
      'The report directory must be outside both compared stores'
    );
  }

  await rm(reportDir, { recursive: true, force: true });
  await mkdir(reportDir, { recursive: true });

  const beforeInfo = runInfo(dirA, runA);
  const afterInfo = runInfo(dirB, runB);
  const fingerprintDifferences = compareRuns(
    runA,
    runB,
    beforeInfo.label,
    afterInfo.label
  );

  const projects = [];

  for (const project of projectNames) {
    const [sideA, sideB] = await Promise.all([
      loadProject(dirA, project),
      loadProject(dirB, project),
    ]);

    if (
      sideA.entries.size === 0 &&
      sideB.entries.size === 0 &&
      !sideA.hasIndex &&
      !sideB.hasIndex
    ) {
      continue;
    }

    const ids = [
      ...new Set([...sideA.entries.keys(), ...sideB.entries.keys()]),
    ].sort();
    const entries = [];
    const counts = Object.fromEntries(STATUS_KEYS.map(key => [key, 0]));

    for (const id of ids) {
      const fileA = sideA.entries.get(id);
      const fileB = sideB.entries.get(id);
      const entry = {
        id,
        status: 'identical',
        pixels: null,
        percent: null,
        widthA: null,
        heightA: null,
        widthB: null,
        heightB: null,
        reason: null,
        before: null,
        after: null,
        diff: null,
      };

      const [bufferA, bufferB] = await Promise.all([
        fileA ? readFile(fileA) : null,
        fileB ? readFile(fileB) : null,
      ]);
      const dimensionsA = bufferA ? pngDimensions(bufferA) : null;
      const dimensionsB = bufferB ? pngDimensions(bufferB) : null;
      if (dimensionsA) {
        entry.widthA = dimensionsA.width;
        entry.heightA = dimensionsA.height;
      }
      if (dimensionsB) {
        entry.widthB = dimensionsB.width;
        entry.heightB = dimensionsB.height;
      }

      if (fileA) {
        entry.before = await copyScreenshot(
          fileA,
          reportDir,
          'before',
          project,
          id
        );
      }
      if (fileB) {
        entry.after = await copyScreenshot(
          fileB,
          reportDir,
          'after',
          project,
          id
        );
      }

      if (!fileA) {
        entry.status = 'new';
      } else if (!fileB) {
        entry.status = 'missing';
      } else if (sha256(bufferA) !== sha256(bufferB)) {
        try {
          const result = await diffPngs(
            bufferA,
            bufferB,
            path.join(
              reportDir,
              'images',
              'diff',
              project,
              `${safeImageId(id)}.png`
            )
          );
          entry.status = result.status;
          entry.pixels = result.pixels;
          entry.percent = result.percent;
          entry.widthA = result.widthA;
          entry.heightA = result.heightA;
          entry.widthB = result.widthB;
          entry.heightB = result.heightB;
          entry.reason = result.reason;
          if (result.diffFile) {
            entry.diff = relativeUrl(reportDir, result.diffFile);
          }
        } catch (error) {
          entry.status = 'changed';
          entry.reason = `failed to decode PNG: ${error.message}`;
        }
      }

      counts[entry.status] += 1;
      entries.push(entry);
    }

    const screenshotBases = new Set(
      [...sideA.entries.keys(), ...sideB.entries.keys()].map(
        id => id.split('/')[0]
      )
    );
    const skipped = stories.filter(
      story => !screenshotBases.has(story.split('/')[0])
    );

    projects.push({
      name: project,
      counts,
      entries,
      skipped,
    });
  }

  const totals = Object.fromEntries(STATUS_KEYS.map(key => [key, 0]));
  for (const project of projects) {
    for (const key of STATUS_KEYS) {
      totals[key] += project.counts[key];
    }
  }

  const totalScreenshots = STATUS_KEYS.reduce(
    (sum, key) => sum + totals[key],
    0
  );

  const changed = projects.flatMap(project =>
    project.entries
      .filter(entry => entry.status === 'changed')
      .map(entry => ({
        project: project.name,
        id: entry.id,
        pixels: entry.pixels,
        percent: entry.percent,
        reason: entry.reason,
      }))
  );

  const generatedAt = new Date().toISOString();
  const manifest = {
    generatedAt,
    before: beforeInfo,
    after: afterInfo,
    comparable: fingerprintDifferences.length === 0,
    fingerprintDifferences,
    projects,
    totals,
    totalScreenshots,
    changed,
  };

  const summary = {
    generatedAt,
    before: beforeInfo,
    after: afterInfo,
    comparable: manifest.comparable,
    fingerprintDifferences,
    projects: Object.fromEntries(
      projects.map(project => [
        project.name,
        { counts: project.counts, skipped: project.skipped },
      ])
    ),
    totals,
    totalScreenshots,
    changed,
  };

  await writeFile(
    path.join(reportDir, 'index.html'),
    renderReportHtml(manifest)
  );
  await writeFile(
    path.join(reportDir, 'summary.json'),
    `${JSON.stringify(summary, null, 2)}\n`
  );
  await writeFile(path.join(reportDir, 'summary.md'), summaryMarkdown(summary));

  return {
    reportDir,
    beforeInfo,
    afterInfo,
    projects,
    totals,
    totalScreenshots,
    changed,
    fingerprintDifferences,
  };
};

// ---------------------------------------------------------------- markdown

const summaryMarkdown = summary => {
  const lines = [
    `# Screenshot diff: ${summary.before.label} \u2192 ${summary.after.label}`,
    '',
    `**${summary.totals.changed} changed** \u00b7 ${summary.totals.new} new \u00b7 ${summary.totals.missing} removed \u00b7 ${summary.totals.identical} identical`,
    '',
  ];

  if (!summary.comparable) {
    lines.push(
      `> Warning: runs are not directly comparable (${summary.fingerprintDifferences.join(
        '; '
      )}).`,
      ''
    );
  }

  lines.push(
    '| Project | Identical | Changed | New | Removed |',
    '| --- | ---: | ---: | ---: | ---: |'
  );
  for (const [name, project] of Object.entries(summary.projects)) {
    const counts = project.counts;
    lines.push(
      `| ${name} | ${counts.identical} | ${counts.changed} | ${counts.new} | ${counts.missing} |`
    );
  }
  lines.push(
    `| **Total** | **${summary.totals.identical}** | **${summary.totals.changed}** | **${summary.totals.new}** | **${summary.totals.missing}** |`,
    ''
  );

  if (summary.changed.length) {
    lines.push('Changed screenshots:', '');
    for (const entry of summary.changed) {
      const detail =
        entry.pixels !== null
          ? `${formatInt(entry.pixels)} px (${formatPercent(entry.percent)})`
          : entry.reason || 'dimensions changed';
      lines.push(`- \`${entry.project}/${entry.id}\` - ${detail}`);
    }
  } else {
    lines.push('No changed screenshots.');
  }

  const shas = [
    `before \`${summary.before.sha ?? 'unknown'}\``,
    `after \`${summary.after.sha ?? 'unknown'}\``,
  ].join(' \u00b7 ');
  lines.push('', `Full shas: ${shas}`, '');
  return lines.join('\n');
};

// --------------------------------------------------------------------- cli

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const result = await compareStores(options);

  const differing =
    result.totals.changed + result.totals.new + result.totals.missing;

  console.log(
    `[screenshot-regression-test:compare] ${result.beforeInfo.label} -> ${result.afterInfo.label}`
  );
  if (result.fingerprintDifferences.length) {
    console.warn(
      `[screenshot-regression-test:compare] WARNING: runs are not directly comparable: ${result.fingerprintDifferences.join(
        '; '
      )}`
    );
  }
  for (const project of result.projects) {
    const counts = STATUS_KEYS.map(
      key => `${project.counts[key]} ${STATUS_LABELS[key].toLowerCase()}`
    ).join(', ');
    const skipped = project.skipped.length
      ? `, ${project.skipped.length} skipped`
      : '';
    console.log(`[screenshot-regression-test:compare] ${project.name}: ${counts}${skipped}`);
  }
  console.log(
    `[screenshot-regression-test:compare] ${result.totalScreenshots} screenshot(s): ${result.totals.changed} changed, ${result.totals.new} new, ${result.totals.missing} removed, ${result.totals.identical} identical`
  );
  console.log(
    `[screenshot-regression-test:compare] report: ${path.join(result.reportDir, 'index.html')}`
  );

  if (differing > 0 && options.failOnDiff) {
    process.exitCode = 1;
  } else if (differing > 0) {
    console.log(
      '[screenshot-regression-test:compare] report-only; pass --fail-on-diff to exit 1 on differences'
    );
  }
};

main().catch(error => {
  if (error instanceof UsageError) {
    console.error(`[screenshot-regression-test:compare] ${error.message}`);
    console.error(USAGE);
    process.exit(2);
  }
  console.error(error);
  process.exit(1);
});
