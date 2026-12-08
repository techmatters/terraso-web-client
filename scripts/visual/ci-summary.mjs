#!/usr/bin/env node
/*
 * Turns report/summary.json into the markdown body of the pull request comment.
 *
 *   node scripts/visual/ci-summary.mjs --report report \
 *     --report-url https://pr-42-worker.example.workers.dev \
 *     [--deployment-url https://abc123-pr-42-worker.example.workers.dev] \
 *     --run-url https://github.com/org/repo/actions/runs/123 \
 *     [--no-baseline] [--out comment.md]
 *
 * The first line is a hidden marker so the workflow can find and update its
 * previous comment instead of posting a new one on every push.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MARKER = '<!-- visual-report -->';
const MAX_LISTED_CHANGES = 12;

const USAGE =
  'Usage: node scripts/visual/ci-summary.mjs [--report report] [--out comment.md] ' +
  '[--report-url URL] [--deployment-url URL] [--run-url URL] [--no-baseline]';

class UsageError extends Error {}

const parseArgs = argv => {
  const options = {
    report: 'report',
    out: null,
    reportUrl: '',
    deploymentUrl: '',
    runUrl: '',
    noBaseline: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => {
      if (index + 1 >= argv.length) {
        throw new UsageError(`${arg} requires a value`);
      }
      index += 1;
      return argv[index];
    };

    if (arg === '--report') {
      options.report = value();
    } else if (arg.startsWith('--report=')) {
      options.report = arg.slice('--report='.length);
    } else if (arg === '--out') {
      options.out = value();
    } else if (arg.startsWith('--out=')) {
      options.out = arg.slice('--out='.length);
    } else if (arg === '--report-url') {
      options.reportUrl = value();
    } else if (arg.startsWith('--report-url=')) {
      options.reportUrl = arg.slice('--report-url='.length);
    } else if (arg === '--deployment-url') {
      options.deploymentUrl = value();
    } else if (arg.startsWith('--deployment-url=')) {
      options.deploymentUrl = arg.slice('--deployment-url='.length);
    } else if (arg === '--run-url') {
      options.runUrl = value();
    } else if (arg.startsWith('--run-url=')) {
      options.runUrl = arg.slice('--run-url='.length);
    } else if (arg === '--no-baseline') {
      options.noBaseline = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new UsageError(`Unknown option: ${arg}`);
    }
  }

  return options;
};

const trimSlash = value => value.replace(/\/+$/, '');

const encodePath = value =>
  value
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');

const formatInt = value =>
  typeof value === 'number' ? value.toLocaleString('en-US') : 'n/a';

const formatPercent = value => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'dimensions changed';
  }
  if (value > 0 && value < 0.01) {
    return '<0.01%';
  }
  return `${value.toFixed(2)}%`;
};

const changeDetail = entry =>
  typeof entry.pixels === 'number'
    ? `${formatInt(entry.pixels)} px (${formatPercent(entry.percent)})`
    : entry.reason || 'dimensions changed';

const summaryTable = summary => {
  const lines = [
    '| Project | Identical | Changed | New | Removed |',
    '| --- | ---: | ---: | ---: | ---: |',
  ];
  for (const [name, project] of Object.entries(summary.projects)) {
    const counts = project.counts;
    lines.push(
      `| ${name} | ${counts.identical} | ${counts.changed} | ${counts.new} | ${counts.missing} |`
    );
  }
  const totals = summary.totals;
  lines.push(
    `| **Total** | **${totals.identical}** | **${totals.changed}** | **${totals.new}** | **${totals.missing}** |`
  );
  return lines;
};

const skippedLine = summary => {
  const skipped = Object.entries(summary.projects)
    .filter(([, project]) => project.skipped?.length)
    .map(
      ([name, project]) =>
        `${name}: ${project.skipped.map(id => `\`${id}\``).join(', ')}`
    );
  return skipped.length ? `Skipped stories: ${skipped.join('; ')}.` : null;
};

const linkLine = (reportUrl, deploymentUrl, runUrl) => {
  if (!reportUrl) {
    const runLink = runUrl ? ` See the [workflow run](${runUrl}).` : '';
    return `_Cloudflare deployment skipped or unavailable. The report is attached to the workflow artifact.${runLink}_`;
  }
  const links = [`[Open the full report](${reportUrl}/index.html)`];
  if (deploymentUrl) {
    links.push(`[Report for this commit](${deploymentUrl}/index.html)`);
  }
  links.push(`[Open embedded preview](${reportUrl}/embed.html)`);
  if (runUrl) {
    links.push(`[Workflow run](${runUrl})`);
  }
  return links.join(' \u00b7 ');
};

const firstChanged = summary =>
  Array.isArray(summary.changed) && summary.changed.length
    ? summary.changed[0]
    : null;

const commentMarkdown = (summary, options) => {
  const before = options.noBaseline ? 'no baseline' : summary.before.label;
  const lines = [
    MARKER,
    `## Visual diff: ${before} \u2192 ${summary.after.label}`,
    '',
    `**${summary.totals.changed} changed** \u00b7 ${summary.totals.new} new \u00b7 ${summary.totals.missing} removed \u00b7 ${summary.totals.identical} identical \u00b7 ${summary.totalScreenshots} screenshots`,
    '',
  ];

  if (options.noBaseline) {
    lines.push(
      '> **No baseline.** The merge-base has no visual harness (or its cached run was unavailable), so every screenshot is reported as new. The head run still completed; the report contains only "after" images.',
      ''
    );
  }

  if (!summary.comparable && !options.noBaseline) {
    lines.push(
      `> **Runs are not directly comparable.** ${summary.fingerprintDifferences.join('; ')}.`,
      ''
    );
  }

  lines.push(...summaryTable(summary), '');
  const skipped = skippedLine(summary);
  if (skipped) {
    lines.push(skipped, '');
  }

  if (summary.changed.length) {
    const listed = summary.changed.slice(0, MAX_LISTED_CHANGES);
    lines.push(
      '<details>',
      `<summary>Changed screenshots (${summary.changed.length})</summary>`,
      ''
    );
    for (const entry of listed) {
      lines.push(
        `- \`${entry.project}/${entry.id}\` \u2014 ${changeDetail(entry)}`
      );
    }
    const remaining = summary.changed.length - listed.length;
    if (remaining > 0) {
      lines.push(`- \u2026 and ${remaining} more in the full report.`);
    }
    lines.push('', '</details>', '');
  } else {
    lines.push('No changed screenshots.', '');
  }

  lines.push(
    linkLine(
      trimSlash(options.reportUrl),
      trimSlash(options.deploymentUrl),
      options.runUrl
    ),
    ''
  );

  const changed = firstChanged(summary);
  const imageBase = trimSlash(options.deploymentUrl || options.reportUrl);
  if (imageBase && changed) {
    const imageUrl = `${imageBase}/images/after/${encodePath(changed.project)}/${encodePath(
      changed.id
    )}.png`;
    lines.push(`![${changed.project}/${changed.id}](${imageUrl})`, '');
  }

  lines.push(
    `<sub>Generated ${summary.generatedAt} by \`.github/workflows/visual.yml\`.</sub>`,
    ''
  );
  return lines.join('\n');
};

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const summaryFile = path.join(options.report, 'summary.json');
  let summary;
  try {
    summary = JSON.parse(await readFile(summaryFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new UsageError(`Summary not found: ${summaryFile}`);
    }
    throw error;
  }

  const markdown = commentMarkdown(summary, options);
  if (options.out) {
    await writeFile(options.out, markdown);
  } else {
    process.stdout.write(markdown);
  }
};

main().catch(error => {
  if (error instanceof UsageError) {
    console.error(`[visual:ci-summary] ${error.message}`);
    console.error(USAGE);
    process.exit(2);
  }
  console.error(error);
  process.exit(1);
});
