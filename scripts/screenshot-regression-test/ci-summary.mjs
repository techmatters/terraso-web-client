#!/usr/bin/env node
/*
 * Turns report/manifest.json into the markdown body of the pull request comment.
 *
 *   node scripts/screenshot-regression-test/ci-summary.mjs --report report \
 *     [--report-url https://pr-42-web-app-screenshot-test.example.workers.dev] \
 *     [--deployment-url https://abc123-pr-42.example.workers.dev] \
 *     --run-url https://github.com/org/repo/actions/runs/123 [--no-baseline] \
 *     [--out comment.md]
 *
 * The first line is a hidden marker so the workflow can find and update its
 * previous comment instead of posting a new one on every push.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const MARKER = '<!-- screenshot-regression-test -->';

const USAGE =
  'Usage: node scripts/screenshot-regression-test/ci-summary.mjs [--report report] [--out comment.md] ' +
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
    } else if (arg === '--out') {
      options.out = value();
    } else if (arg === '--report-url') {
      options.reportUrl = value();
    } else if (arg === '--deployment-url') {
      options.deploymentUrl = value();
    } else if (arg === '--run-url') {
      options.runUrl = value();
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

// The run URL is https://github.com/<owner>/<repo>/actions/runs/<id>, so the
// repository prefix also gives us the commit link without another argument.
const repositoryUrl = runUrl => {
  const match = /^(.*)\/actions\/runs\/\d+/.exec(runUrl);
  return match ? match[1] : '';
};

const trimSlash = value => value.replace(/\/+$/, '');

const linksLine = (summary, options) => {
  const links = [];
  if (options.reportUrl) {
    links.push(`[Report](${trimSlash(options.reportUrl)})`);
  }
  if (options.deploymentUrl) {
    links.push(`[This deployment](${trimSlash(options.deploymentUrl)})`);
  }

  const repository = repositoryUrl(options.runUrl);
  if (repository && summary.after.sha) {
    links.push(`[This commit](${repository}/commit/${summary.after.sha})`);
  }
  if (options.runUrl) {
    links.push(`[Workflow run](${options.runUrl})`);
  }

  const artifact = '_The full report is attached to the workflow artifact._';
  if (options.reportUrl) {
    return links.join(' \u00b7 ');
  }
  return links.length > 0 ? `${artifact} ${links.join(' \u00b7 ')}` : artifact;
};

const commentMarkdown = (summary, options) => {
  const before = options.noBaseline ? 'no baseline' : summary.before.label;
  const counts = summary.totals;
  const lines = [
    MARKER,
    `## Screenshot diff: ${before} \u2192 ${summary.after.label}`,
    '',
    `${counts.changed} changed \u00b7 ${counts.new} new \u00b7 ${counts.missing} removed \u00b7 ${counts.identical} identical \u00b7 ${summary.totalScreenshots} screenshots`,
    '',
  ];

  if (options.noBaseline) {
    lines.push(
      '> **No baseline available.** The merge-base has no screenshot harness, or the baseline run failed, so every screenshot is reported as new. The report contains only "after" images.',
      ''
    );
  }

  lines.push(linksLine(summary, options), '');

  return lines.join('\n');
};

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const manifestFile = path.join(options.report, 'manifest.json');
  let summary;
  try {
    summary = JSON.parse(await readFile(manifestFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new UsageError(`Manifest not found: ${manifestFile}`);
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
    console.error(`[screenshot-regression-test:ci-summary] ${error.message}`);
    console.error(USAGE);
    process.exit(2);
  }
  console.error(error);
  process.exit(1);
});
