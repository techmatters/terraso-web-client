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

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { collectRunManifest, runFile, screenshotsDir, storeKey } from './store';
import type { FullConfig } from '@playwright/test';

const WORKER_INDEX = /^index\.\d+\.json$/;

type Entry = { id: string; file: string; hash: string; status: string };

const listDirs = async (dir: string) => {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name);
  } catch {
    return [];
  }
};

const merge = async (project: string) => {
  const dir = path.join(screenshotsDir, project);
  const files = (await readdir(dir)).filter(file => WORKER_INDEX.test(file));
  if (files.length === 0) {
    return;
  }

  const entries: Entry[] = [];
  for (const file of files) {
    const parsed = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
    entries.push(...parsed.entries);
    await rm(path.join(dir, file));
  }

  entries.sort((a, b) => a.id.localeCompare(b.id));

  await writeFile(
    path.join(dir, 'index.json'),
    `${JSON.stringify({ store: storeKey, project, entries }, null, 2)}\n`
  );
  console.log(
    `[screenshot-regression-test] store ${storeKey}/${project}: ${entries.length} screenshot(s)`
  );
};

const globalTeardown = async (config: FullConfig) => {
  const projects = await listDirs(screenshotsDir);
  for (const project of projects) {
    await merge(project);
  }

  await mkdir(screenshotsDir, { recursive: true });
  await writeFile(
    runFile,
    `${JSON.stringify(collectRunManifest(config), null, 2)}\n`
  );
};

export default globalTeardown;
