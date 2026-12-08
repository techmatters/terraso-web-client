/*
 * Copyright © 2021-2023 Technology Matters
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see https://www.gnu.org/licenses/.
 */

import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const git = (args: string) =>
  execSync(`git ${args}`, { cwd: repoRoot, encoding: 'utf8' }).trim();

export const gitSha = git('rev-parse HEAD');
export const dirty = git('status --porcelain').length > 0;

const buildStoreKey = () => {
  let key = process.env.SCREENSHOT_REGRESSION_TEST_STORE || gitSha;
  if (dirty) {
    key += '-dirty';
  }
  if (process.env.SCREENSHOT_REGRESSION_TEST_RUN) {
    key += `-run${process.env.SCREENSHOT_REGRESSION_TEST_RUN}`;
  }
  return key;
};

export const storeKey = buildStoreKey();

export const screenshotsDir = path.join(repoRoot, '.screenshots', storeKey);

export const storiesFile = path.join(screenshotsDir, 'stories.json');

export const runFile = path.join(screenshotsDir, 'run.json');

export const projectScreenshotsDir = (project: string) =>
  path.join(screenshotsDir, project);

// ------------------------------------------------------------- run manifest

type Viewport = { width: number; height: number };

type ConfigLike = {
  use?: { viewport?: Viewport | null };
  projects?: {
    name: string;
    use?: { viewport?: Viewport | null };
  }[];
};

const require = createRequire(import.meta.url);

const playwrightVersion = () => {
  try {
    return (require('@playwright/test/package.json') as { version: string })
      .version;
  } catch {
    return 'unknown';
  }
};

/**
 * Metadata for `<store>/run.json`: everything needed to explain a store
 * directory later (which commit, which runtime, which viewports). Written by
 * screenshot-regression-test/globalTeardown.ts.
 */
export const collectRunManifest = (config?: ConfigLike) => {
  const fallbackViewport = config?.use?.viewport ?? null;
  const projects = Object.fromEntries(
    (config?.projects ?? []).map(project => [
      project.name,
      project.use?.viewport ?? fallbackViewport,
    ])
  );

  return {
    store: storeKey,
    gitSha,
    dirty,
    node: process.version,
    playwright: playwrightVersion(),
    platform: process.platform,
    arch: process.arch,
    projects,
    SCREENSHOT_REGRESSION_TEST_RUN:
      process.env.SCREENSHOT_REGRESSION_TEST_RUN ?? null,
  };
};
