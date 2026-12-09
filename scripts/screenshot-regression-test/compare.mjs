#!/usr/bin/env node
/*
 * Compares two screenshot stores and emits a static HTML report.
 *
 *   node scripts/screenshot-regression-test/compare.mjs <storeA> <storeB> [--out report] [--fail-on-diff]
 *
 * <storeA> and <storeB> are store directories written by the harness, e.g.
 *   .screenshots/<sha>-run1 .screenshots/<sha>-run2
 *
 * The report directory holds index.html, report.css, report.js, manifest.json,
 * images/ (before and after) and diffs/, all local, so it opens from file://.
 * It is report-only by default (exit 0); --fail-on-diff exits 1 when any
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
import { fileURLToPath } from 'node:url';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;

const USAGE =
  'Usage: node scripts/screenshot-regression-test/compare.mjs <storeA> <storeB> [--out report] [--fail-on-diff]';

// The machine-readable status key stays `missing`; the report calls it Removed.
const STATUS_KEYS = ['identical', 'changed', 'new', 'missing'];

// `index.html` is template.html with this token replaced by the manifest, so
// the shell stays a readable HTML file instead of a template literal.
const MANIFEST_TOKEN = '"__MANIFEST_JSON__"';
const REPORT_ASSETS_DIR = fileURLToPath(new URL('./report/', import.meta.url));

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

const toPosix = value => value.split(path.sep).join('/');

const formatInt = value => Number(value).toLocaleString('en-US');

class UsageError extends Error {}

// --------------------------------------------------------------- arguments

const parseArgs = argv => {
  const positional = [];
  let out = 'report';
  let failOnDiff = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--out') {
      index += 1;
      if (index >= argv.length) {
        throw new UsageError('--out requires a directory argument');
      }
      out = argv[index];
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

// Screenshot ids are store-relative paths without the extension, so
// `desktop/landscape-view/view.png` is the id `landscape-view/view`.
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
      const id = toPosix(relative).replace(/\.png$/i, '');
      found.set(id, path.join(root, relative));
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

const sortProjectNames = names => {
  const rank = name => (name === 'desktop' ? 0 : name === 'mobile' ? 1 : 2);
  return [...names].sort((first, second) => {
    const difference = rank(first) - rank(second);
    return difference !== 0 ? difference : first.localeCompare(second);
  });
};

// The store directory is the only metadata left, so labels are derived from
// it: `.screenshots/<sha>-run1` reads as `79a9462c-run1`.
const describeStore = dir => {
  const store = path.basename(dir);
  const match = /^([0-9a-f]{40})(.*)$/i.exec(store);
  if (match) {
    return {
      label: `${match[1].slice(0, 8)}${match[2]}`,
      store,
      sha: match[1],
    };
  }
  return {
    label: store.length > 28 ? `${store.slice(0, 8)}...` : store,
    store,
    sha: null,
  };
};

// ------------------------------------------------------------ image compare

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
  const relative = `images/${kind}/${project}/${safeImageId(id)}.png`;
  const dest = path.join(reportDir, relative);
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(src, dest);
  return relative;
};

// ------------------------------------------------------------- comparison

const compareStores = async ({ dirA, dirB, out }) => {
  await assertDirectory(dirA);
  await assertDirectory(dirB);
  if (overlaps(out, dirA) || overlaps(out, dirB)) {
    throw new UsageError(
      'The report directory must be outside both compared stores'
    );
  }

  const projectNames = sortProjectNames([
    ...new Set([
      ...(await listProjectDirs(dirA)),
      ...(await listProjectDirs(dirB)),
    ]),
  ]);

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const before = describeStore(dirA);
  const after = describeStore(dirB);
  const projects = [];

  for (const project of projectNames) {
    const [filesA, filesB] = await Promise.all([
      walkPngs(path.join(dirA, project)),
      walkPngs(path.join(dirB, project)),
    ]);
    if (filesA.size === 0 && filesB.size === 0) {
      continue;
    }

    const ids = [...new Set([...filesA.keys(), ...filesB.keys()])].sort();
    const entries = [];
    const counts = Object.fromEntries(STATUS_KEYS.map(key => [key, 0]));

    for (const id of ids) {
      const fileA = filesA.get(id);
      const fileB = filesB.get(id);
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
        entry.before = await copyScreenshot(fileA, out, 'before', project, id);
      }
      if (fileB) {
        entry.after = await copyScreenshot(fileB, out, 'after', project, id);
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
            path.join(out, 'diffs', project, `${safeImageId(id)}.png`)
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
            entry.diff = toPosix(path.relative(out, result.diffFile));
          }
        } catch (error) {
          entry.status = 'changed';
          entry.reason = `failed to decode PNG: ${error.message}`;
        }
      }

      counts[entry.status] += 1;
      entries.push(entry);
    }

    projects.push({ name: project, counts, entries });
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

  const manifest = {
    generatedAt: new Date().toISOString(),
    before,
    after,
    projects,
    totals,
    totalScreenshots,
    changed,
  };

  await writeReport(out, manifest);

  return { reportDir: out, before, after, projects, totals, totalScreenshots };
};

// ------------------------------------------------------------------ output

const writeReport = async (reportDir, manifest) => {
  const template = await readFile(
    path.join(REPORT_ASSETS_DIR, 'template.html'),
    'utf8'
  );
  const json = JSON.stringify(manifest)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  await Promise.all([
    writeFile(
      path.join(reportDir, 'index.html'),
      template.replace(MANIFEST_TOKEN, () => json)
    ),
    writeFile(
      path.join(reportDir, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    ),
    copyFile(
      path.join(REPORT_ASSETS_DIR, 'report.css'),
      path.join(reportDir, 'report.css')
    ),
    copyFile(
      path.join(REPORT_ASSETS_DIR, 'report.js'),
      path.join(reportDir, 'report.js')
    ),
  ]);
};

// --------------------------------------------------------------------- cli

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const result = await compareStores(options);

  const differing =
    result.totals.changed + result.totals.new + result.totals.missing;

  console.log(
    `[screenshot-regression-test:compare] ${result.before.label} -> ${result.after.label}`
  );
  for (const project of result.projects) {
    const counts = STATUS_KEYS.map(key => `${project.counts[key]} ${key}`).join(
      ', '
    );
    console.log(
      `[screenshot-regression-test:compare] ${project.name}: ${counts}`
    );
  }
  console.log(
    `[screenshot-regression-test:compare] ${result.totalScreenshots} screenshot(s): ${result.totals.changed} changed, ${result.totals.new} new, ${result.totals.missing} missing, ${result.totals.identical} identical`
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
