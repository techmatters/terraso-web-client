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

import { expect, test } from '../../screenshot-regression-test/fixtures/mapbox';
import { shot } from '../../screenshot-regression-test/shot';
import type { Page } from '@playwright/test';

const STORY_MAP_TITLE = 'River Stories';
const CHAPTER_TITLE = 'Following the Water';
const CHAPTER_DESCRIPTION =
  'Communities along the river track water quality from the headwaters to the valley.';

const RIVER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAkCAIAAAC2bqvFAAAASUlEQVR42u3PMQ0AIAwAsCnBBja45wUb3GhCESJ2LWlSA411XmshICAgICAgIFAIzJ2tCQgICAgICAhUAiNvawICAgICAgICBR8yh5qmg7EuOQAAAABJRU5ErkJggg==',
  'base64'
);
const MEADOW_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAkCAIAAAC2bqvFAAAAXUlEQVR42u3XQQ0AIQwEwKo7TScHJWhCwimABylHmkyyAnZe7cbbntIJAAAAAACA7Iw+TQHAov0JQ/xZ/QQDYKt9oiFutc8yAAAAAAAAuMSeOXvAIjPqAQAAAIrmA/uxAXqkRGdWAAAAAElFTkSuQmCC',
  'base64'
);

const FLOW_GEOJSON = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Upper station' },
      geometry: { type: 'Point', coordinates: [-80.12, 0.82] },
    },
    {
      type: 'Feature',
      properties: { name: 'Middle station' },
      geometry: { type: 'Point', coordinates: [-80.05, 0.75] },
    },
    {
      type: 'Feature',
      properties: { name: 'Lower station' },
      geometry: { type: 'Point', coordinates: [-79.99, 0.79] },
    },
  ],
});

const waitForSave = async (page: Page) => {
  await expect(page.getByText('Saving…')).toBeVisible();
  await expect(page.getByText('Draft saved')).toBeVisible({ timeout: 20_000 });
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
  await expect(page.getByRole('button', { name: 'Preview draft' })).toBeVisible(
    { timeout: 20_000 }
  );
  await expect(
    editorHeader(page).getByRole('heading', { name: STORY_MAP_TITLE })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add new chapter' }).click();
  await expect(
    page.getByRole('region', { name: 'Chapter: Untitled' })
  ).toBeVisible();
  await waitForSave(page);
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/titled');

  // Titling the chapter.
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
  await waitForSave(page);
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/chapter');

  // Giving the chapter content.
  let chapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  const description = chapter.locator('[aria-label="Chapter description"]');
  await description.click();
  await page.keyboard.type(CHAPTER_DESCRIPTION);
  await editorHeader(page)
    .getByRole('heading', { name: STORY_MAP_TITLE })
    .click();
  await waitForSave(page);
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/content');

  // Uploading two media files to the chapter.
  const addMedia = async (file: {
    name: string;
    mimeType: string;
    buffer: Buffer;
  }) => {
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
    await waitForSave(page);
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
    buffer: Buffer.from(FLOW_GEOJSON),
  });

  const createLayerDialog = page
    .getByRole('dialog')
    .filter({ hasText: 'Layer Title' });
  await expect(createLayerDialog).toBeVisible({ timeout: 15_000 });
  await createLayerDialog
    .getByLabel(/Layer Title/)
    .fill('River Monitoring Sites');
  await createLayerDialog.getByRole('button', { name: 'Square' }).click();
  await createLayerDialog.getByRole('button', { name: 'Next' }).click();
  await expect(createLayerDialog).toBeHidden();
  await expect(layerDialog).toBeHidden();
  await expect(mapDialog.getByText(/Map Layer:/)).toBeVisible();
  await expect(mapDialog.getByText('River Monitoring Sites')).toBeVisible();
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/dataset');

  await mapDialog.getByRole('button', { name: 'Save Map' }).click();
  await expect(mapDialog).toBeHidden();
  await waitForSave(page);

  // Swapping the chapter alignment.
  chapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  await chapter.getByRole('button', { name: 'Align Right' }).click();
  await waitForSave(page);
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
  await expect(previewTitle).toHaveCSS('opacity', '0.99');
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/preview-title');

  await previewTitle.getByRole('link', { name: CHAPTER_TITLE }).click();
  const previewChapter = page.getByRole('region', {
    name: `Chapter: ${CHAPTER_TITLE}`,
  });
  await expect(previewChapter).toBeVisible();
  await expect(previewChapter).toHaveCSS('opacity', '0.99');
  await page.mouse.move(0, 0);
  await shot(page, 'story-map-update/preview-chapter');
});
