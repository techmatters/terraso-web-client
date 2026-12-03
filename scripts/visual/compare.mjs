#!/usr/bin/env node
/*
 * Compares two visual screenshot stores and emits a static HTML report.
 *
 *   node scripts/visual/compare.mjs <dirA> <dirB> [--out report]
 *
 * <dirA> and <dirB> are store directories, e.g.
 *   .screenshots/<sha>-run1 .screenshots/<sha>-run2
 *
 * Writes <out>/index.html plus <out>/diffs/<id>.png for changed images.
 * Exits non-zero when anything differs (identical = exit 0).
 */

import { createHash } from 'node:crypto';
import {
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

const walkPngs = async (root, prefix = '') => {
  const found = new Map();
  const entries = await readdir(path.join(root, prefix), {
    withFileTypes: true,
  });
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

const toPosix = value => value.split(path.sep).join('/');

const relativeUrl = (fromDir, target) =>
  encodeURI(toPosix(path.relative(fromDir, target)));

const parseArgs = argv => {
  const positional = [];
  let out = 'report';
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--out') {
      out = argv[index + 1];
      index += 1;
    } else {
      positional.push(argv[index]);
    }
  }
  if (positional.length !== 2) {
    console.error(
      'Usage: node scripts/visual/compare.mjs <dirA> <dirB> [--out report]'
    );
    process.exit(2);
  }
  return { dirA: path.resolve(positional[0]), dirB: path.resolve(positional[1]), out };
};

const diffImages = async (fileA, fileB, diffFile) => {
  const [bufferA, bufferB] = await Promise.all([
    readFile(fileA),
    readFile(fileB),
  ]);
  const imageA = PNG.sync.read(bufferA);
  const imageB = PNG.sync.read(bufferB);

  if (imageA.width !== imageB.width || imageA.height !== imageB.height) {
    return {
      status: 'changed',
      reason: `size ${imageA.width}x${imageA.height} vs ${imageB.width}x${imageB.height}`,
      pixels: null,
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

  if (pixels === 0) {
    return { status: 'identical', pixels, diffFile: null };
  }

  await mkdir(path.dirname(diffFile), { recursive: true });
  await writeFile(diffFile, PNG.sync.write(diff));
  return { status: 'changed', pixels, diffFile };
};

const html = (manifest, manifestJson) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Visual diff</title>
    <style>
      body { margin: 0; font: 14px/1.4 ui-sans-serif, system-ui, sans-serif; background: #0f172a; color: #e2e8f0; }
      header { position: sticky; top: 0; padding: 16px 24px; background: #111c33; border-bottom: 1px solid #1e293b; }
      h1 { margin: 0 0 4px; font-size: 18px; }
      .summary { font-size: 13px; color: #94a3b8; }
      .summary b { color: #e2e8f0; }
      .entry { padding: 20px 24px; border-bottom: 1px solid #1e293b; }
      .entry h2 { margin: 0 0 8px; font-size: 15px; font-family: ui-monospace, monospace; }
      .badge { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; }
      .badge.identical { background: #14532d; color: #bbf7d0; }
      .badge.changed { background: #7f1d1d; color: #fecaca; }
      .badge.new { background: #1e3a8a; color: #bfdbfe; }
      .badge.missing { background: #78350f; color: #fde68a; }
      .images { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
      figure { margin: 0; }
      figcaption { font-size: 12px; color: #94a3b8; margin-bottom: 4px; }
      img { width: 100%; border: 1px solid #1e293b; border-radius: 4px; background: #000; display: block; }
      .empty { color: #64748b; font-size: 12px; }
    </style>
  </head>
  <body>
    <header>
      <h1>Visual diff</h1>
      <div class="summary" id="summary"></div>
    </header>
    <main id="entries"></main>
    <script type="application/json" id="manifest">${manifestJson}</script>
    <script>
      const manifest = JSON.parse(document.getElementById('manifest').textContent);
      const counts = manifest.entries.reduce((acc, entry) => {
        acc[entry.status] = (acc[entry.status] || 0) + 1;
        return acc;
      }, {});
      document.getElementById('summary').innerHTML =
        'A: <b>' + manifest.a + '</b> &middot; B: <b>' + manifest.b + '</b> &middot; ' +
        ['identical', 'changed', 'new', 'missing']
          .map(key => key + ': <b>' + (counts[key] || 0) + '</b>')
          .join(' &middot; ');

      const figure = (caption, src) => src
        ? '<figure><figcaption>' + caption + '</figcaption><img loading="lazy" src="' + src + '" alt="' + caption + '"></figure>'
        : '<figure><figcaption>' + caption + '</figcaption><div class="empty">not present</div></figure>';

      document.getElementById('entries').innerHTML = manifest.entries
        .map(entry => {
          const cells = [
            figure('before (A)', entry.a),
            figure('after (B)', entry.b),
            entry.diff ? figure('diff', entry.diff) : '',
          ].join('');
          return '<section class="entry"><h2>' + entry.id +
            ' <span class="badge ' + entry.status + '">' + entry.status + '</span></h2>' +
            (entry.reason ? '<div class="empty">' + entry.reason + '</div>' : '') +
            '<div class="images">' + cells + '</div></section>';
        })
        .join('');
    </script>
  </body>
</html>
`;

const main = async () => {
  const { dirA, dirB, out } = parseArgs(process.argv.slice(2));

  const [filesA, filesB] = await Promise.all([
    walkPngs(dirA),
    walkPngs(dirB),
  ]);

  const ids = [...new Set([...filesA.keys(), ...filesB.keys()])].sort();

  const reportDir = path.resolve(out);
  await rm(reportDir, { recursive: true, force: true });
  await mkdir(reportDir, { recursive: true });

  const entries = [];

  for (const id of ids) {
    const fileA = filesA.get(id);
    const fileB = filesB.get(id);
    const entry = {
      id: toPosix(id),
      status: 'identical',
      a: fileA ? relativeUrl(reportDir, fileA) : null,
      b: fileB ? relativeUrl(reportDir, fileB) : null,
      diff: null,
      reason: null,
    };

    if (!fileA) {
      entry.status = 'new';
      entries.push(entry);
      continue;
    }
    if (!fileB) {
      entry.status = 'missing';
      entries.push(entry);
      continue;
    }

    const [bufferA, bufferB] = await Promise.all([
      readFile(fileA),
      readFile(fileB),
    ]);
    if (sha256(bufferA) === sha256(bufferB)) {
      entries.push(entry);
      continue;
    }

    const diffFile = path.join(reportDir, 'diffs', id);
    const result = await diffImages(fileA, fileB, diffFile);
    entry.status = result.status;
    entry.reason = result.reason ?? null;
    if (result.pixels !== null) {
      entry.reason = `${result.pixels} pixel(s) differ (sha256 mismatch)`;
    }
    entry.diff = result.diffFile ? relativeUrl(reportDir, result.diffFile) : null;
    entries.push(entry);
  }

  const manifest = { a: dirA, b: dirB, entries };
  await writeFile(path.join(reportDir, 'index.html'), html(manifest, JSON.stringify(manifest)));

  const counts = entries.reduce((acc, entry) => {
    acc[entry.status] = (acc[entry.status] || 0) + 1;
    return acc;
  }, {});

  const summary = ['identical', 'changed', 'new', 'missing']
    .map(key => `${counts[key] || 0} ${key}`)
    .join(', ');

  console.log(`[visual:compare] ${entries.length} screenshot(s): ${summary}`);
  for (const entry of entries) {
    if (entry.status === 'identical') {
      continue;
    }
    console.log(
      `  ${entry.status}: ${entry.id}${entry.reason ? ` (${entry.reason})` : ''}`
    );
  }
  console.log(`[visual:compare] report: ${path.join(reportDir, 'index.html')}`);

  const failures = entries.filter(entry => entry.status !== 'identical');
  if (failures.length > 0) {
    process.exitCode = 1;
  }
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
