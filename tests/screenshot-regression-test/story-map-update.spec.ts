/*
 * Copyright © 2021-2023 Technology Matters
 *
 * This program is free software: you can redistribute it and/or modify it
 * under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or (at your
 * option) any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License
 * for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see https://www.gnu.org/licenses/.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '../../screenshot-regression-test/fixtures/mapbox';
import { shot } from '../../screenshot-regression-test/shot';
import type { Page } from '@playwright/test';

const STORY_MAP_TITLE = 'River Stories';
const CHAPTER_TITLE = 'Following the Water';
const CHAPTER_DESCRIPTION =
  'Communities along the river track water quality from the headwaters to the valley.';
const MAP_LAYER_TITLE = 'River Monitoring Sites';

const FLOW_GEOJSON = readFileSync(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    'screenshot-regression-test',
    'public',
    'map',
    'flow-points.geojson'
  )
);

const RIVER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAkCAIAAAC2bqvFAAAASUlEQVR42u3PMQ0AIAwAsCnBBja45wUb3GhCESJ2LWlSA411XmshICAgICAgIFAIzJ2tCQgICAgICAhUAiNvawICAgICAgICBR8yh5qmg7EuOQAAAABJRU5ErkJggg==',
  'base64'
);
const MEADOW_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAkCAIAAAC2bqvFAAAAXUlEQVR42u3XQQ0AIQwEwKo7TScHJWhCwimABylHmkyyAnZe7cbbntIJAAAAAACA7Iw+TQHAov0JQ/xZ/QQDYKt9oiFutc8yAAAAAAAAuMSeOXvAIjPqAQAAAIrmA/uxAXqkRGdWAAAAAElFTkSuQmCC',
  'base64'
);

type PersistedChapter = {
  title?: string;
  description?: unknown;
  alignment?: string;
  mediaItems?: Array<Record<string, unknown>>;
  dataLayerConfigId?: string;
};

type PersistedConfiguration = {
  title?: string;
  chapters?: PersistedChapter[];
  dataLayers?: Record<string, Record<string, unknown>>;
};

type PersistedServerState = {
  saves: number;
  records: {
    storyMap: {
      title: string;
      configuration: PersistedConfiguration;
    } | null;
    layers: Array<Record<string, unknown>>;
  };
};

const saveCount = (page: Page) =>
  page.evaluate(() => window.__storyMapServer?.saves ?? 0);

const waitForSave = async (page: Page, previousSaves: number) => {
  await expect
    .poll(() => saveCount(page), { timeout: 20_000 })
    .toBeGreaterThan(previousSaves);
  await expect(page.getByText('Draft saved')).toBeVisible();
};

const editorHeader = (page: Page) =>
  page.getByRole('region', { name: 'Story editor Header' });

test('story map create, edit, dataset and preview flow', async ({
  mount,
  page,
}) => {
  await mount('story-map-update/Flow');

  await expect(editorHeader(page)).toBeVisible();
  const titleInput = page.getByRole('textbox', {
    name: 'Story map title (Required)',
  });
  await expect(titleInput).toBeVisible();
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/creation');

  // Creating the story map: the first autosave posts to /story-map/add/ and
  // navigates to the edit route, which loads the saved map via GraphQL.
  await titleInput.fill(STORY_MAP_TITLE);
  await expect(page).toHaveURL(/\/tools\/story-maps\/[^/]+\/[^/]+\/edit$/);
  await expect(page.getByRole('button', { name: 'Preview draft' })).toBeVisible(
    { timeout: 20_000 }
  );
  await expect(
    editorHeader(page).getByRole('heading', { name: STORY_MAP_TITLE })
  ).toBeVisible();

  let saves = await saveCount(page);
  await page.getByRole('button', { name: 'Add new chapter' }).click();
  await expect(
    page.getByRole('region', { name: 'Chapter: Untitled' })
  ).toBeVisible();
  await waitForSave(page, saves);
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/titled');

  // Titling the chapter.
  saves = await saveCount(page);
  const untitledChapter = page.getByRole('region', {
    name: 'Chapter: Untitled',
  });
  await untitledChapter
    .getByRole('textbox', { name: 'Chapter title' })
    .fill(CHAPTER_TITLE);
  await editorHeader(page)
    .getByRole('heading', { name: STORY_MAP_TITLE })
    .click();
  await expect(
    page.getByRole('region', { name: `Chapter: ${CHAPTER_TITLE}` })
  ).toBeVisible();
  await waitForSave(page, saves);
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/chapter');

  // Giving the chapter content.
  saves = await saveCount(page);
  let chapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  const description = chapter.locator('[aria-label="Chapter description"]');
  await description.click();
  await page.keyboard.type(CHAPTER_DESCRIPTION);
  await editorHeader(page)
    .getByRole('heading', { name: STORY_MAP_TITLE })
    .click();
  await waitForSave(page, saves);
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/content');

  // Uploading two media files to the chapter.
  const addMedia = async (file: {
    name: string;
    mimeType: string;
    buffer: Buffer;
  }) => {
    const savesBefore = await saveCount(page);
    chapter = page.getByRole('region', {
      name: `Chapter: ${CHAPTER_TITLE}`,
    });
    await chapter
      .getByRole('button', { name: 'Add media', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Add media' });
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type="file"]').setInputFiles(file);
    const addButton = dialog.getByRole('button', {
      name: 'Add media',
      exact: true,
    });
    await expect(addButton).toBeEnabled();
    await addButton.click();
    await expect(dialog).toBeHidden();
    await waitForSave(page, savesBefore);
  };

  await addMedia({
    name: 'river.png',
    mimeType: 'image/png',
    buffer: RIVER_PNG,
  });
  await addMedia({
    name: 'meadow.png',
    mimeType: 'image/png',
    buffer: MEADOW_PNG,
  });
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/media');

  // Uploading a GeoJSON dataset and configuring it as a map layer.
  chapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  await chapter.getByRole('button', { name: 'Edit Map' }).click();
  const mapDialog = page.getByRole('dialog').filter({ hasText: 'Save Map' });
  await expect(mapDialog).toBeVisible();

  await mapDialog.getByRole('button', { name: 'Add Map Layer' }).click();
  const layerDialog = page
    .getByRole('dialog')
    .filter({ hasText: 'Add a map layer to' });
  await expect(layerDialog).toBeVisible();
  await layerDialog.locator('input[type="file"]').setInputFiles({
    name: 'flow-points.geojson',
    mimeType: 'application/geo+json',
    buffer: FLOW_GEOJSON,
  });

  const createLayerDialog = page
    .getByRole('dialog')
    .filter({ hasText: 'Layer Title' });
  await expect(createLayerDialog).toBeVisible({ timeout: 15_000 });
  await createLayerDialog.getByLabel(/Layer Title/).fill(MAP_LAYER_TITLE);
  await createLayerDialog.getByRole('button', { name: 'Square' }).click();
  await createLayerDialog.getByRole('button', { name: 'Next' }).click();
  await expect(createLayerDialog).toBeHidden();
  await expect(layerDialog).toBeHidden();
  await expect(mapDialog.getByText(/Map Layer:/)).toBeVisible();
  await expect(mapDialog.getByText(MAP_LAYER_TITLE)).toBeVisible();
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/dataset');

  saves = await saveCount(page);
  await mapDialog.getByRole('button', { name: 'Save Map' }).click();
  await expect(mapDialog).toBeHidden();
  await waitForSave(page, saves);

  // Swapping the chapter alignment.
  saves = await saveCount(page);
  chapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  await chapter.getByRole('button', { name: 'Align Right' }).click();
  await waitForSave(page, saves);
  await editorHeader(page)
    .getByRole('heading', { name: STORY_MAP_TITLE })
    .click();
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/alignment');

  // Previewing the title page and the first chapter.
  await page.getByRole('button', { name: 'Preview draft' }).click();
  await expect(page.getByText(/You are previewing/)).toBeVisible();
  const previewTitle = page.getByRole('region', {
    name: `Title for: ${STORY_MAP_TITLE}`,
  });
  await expect(previewTitle).toBeVisible();
  await expect(previewTitle).toHaveAttribute('data-active', 'true');
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/preview-title');

  await previewTitle.getByRole('link', { name: CHAPTER_TITLE }).click();
  const previewChapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  await expect(previewChapter).toBeVisible();
  await expect(previewChapter).toHaveAttribute('data-active', 'true');
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/preview-chapter');

  const persisted = (await page.evaluate(() => ({
    saves: window.__storyMapServer?.saves ?? 0,
    records: window.__storyMapServer?.records ?? null,
  }))) as PersistedServerState | null;

  expect(persisted).not.toBeNull();
  expect(persisted?.records.storyMap?.title).toBe(STORY_MAP_TITLE);
  const config = persisted?.records.storyMap?.configuration;
  expect(config?.title).toBe(STORY_MAP_TITLE);
  expect(config?.chapters).toHaveLength(1);
  const persistedChapter = config?.chapters?.[0];
  expect(persistedChapter?.title).toBe(CHAPTER_TITLE);
  expect(JSON.stringify(persistedChapter?.description)).toContain(
    CHAPTER_DESCRIPTION
  );
  expect(persistedChapter?.alignment).toBe('right');
  const mediaItems = persistedChapter?.mediaItems ?? [];
  expect(mediaItems).toHaveLength(2);
  for (const media of mediaItems) {
    expect(media.contentId).toBeUndefined();
    expect(media.url).toMatch(/^data:image\/png;base64,/);
    expect(media.signedUrl).toMatch(/^data:image\/png;base64,/);
  }
  const dataLayerConfigId = persistedChapter?.dataLayerConfigId;
  expect(dataLayerConfigId).toBeTruthy();
  const dataLayers = config?.dataLayers ?? {};
  expect(Object.keys(dataLayers)).toEqual([dataLayerConfigId]);
  const layer = dataLayerConfigId ? dataLayers[dataLayerConfigId] : undefined;
  expect(layer?.title).toBe(MAP_LAYER_TITLE);
  expect(layer?.visualizeConfig).toMatchObject({ shape: 'square' });
  expect(layer?.geojsonSignedUrl).toMatch(/^data:application\/geo\+json,/);
  expect(layer?.dataEntry).toMatchObject({ name: 'flow-points' });
  expect(persisted?.records.layers).toHaveLength(1);
  expect(persisted?.records.layers[0]).toMatchObject({
    id: dataLayerConfigId,
    title: MAP_LAYER_TITLE,
  });
});
