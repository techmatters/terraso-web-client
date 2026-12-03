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
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const git = (args: string) =>
  execSync(`git ${args}`, { cwd: repoRoot, encoding: 'utf8' }).trim();

const buildStoreKey = () => {
  const base = process.env.VISUAL_STORE || git('rev-parse HEAD');
  let key = base;
  if (git('status --porcelain')) {
    key += '-dirty';
  }
  if (process.env.VISUAL_RUN) {
    key += `-run${process.env.VISUAL_RUN}`;
  }
  return key;
};

export const storeKey = buildStoreKey();

export const screenshotsDir = path.join(repoRoot, '.screenshots', storeKey);

export const projectScreenshotsDir = (project: string) =>
  path.join(screenshotsDir, project);
