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

// Minimal stateful story map server for the editor flow (see README).

import type { ApiFixtures, GraphQLVariables, RestRequest } from './api';
import type { UserNode } from 'terraso-web-client/terrasoApi/shared/graphqlSchema/graphql';
import { createTestUser } from 'terraso-web-client/tests/data/user';

import { readAsDataURL } from 'terraso-web-client/common/fileUtils';

const FIXED_DATE = '2026-01-01T00:00:00.000Z';
const STORY_MAP_ID = '11111111-1111-4111-8111-111111111111';
const STORY_MAP_PUBLIC_ID = 'a1b2c3d4';
const DATA_ENTRY_ID = '22222222-2222-4222-8222-222222222222';
const MAP_LAYER_ID = '33333333-3333-4333-8333-333333333333';

export type StoryMapServer = {
  user: UserNode;
  handlers: ApiFixtures;
  readonly saves: number;
  records: {
    storyMap: Record<string, any> | null;
    layers: Record<string, any>[];
  };
};

declare global {
  interface Window {
    __storyMapServer?: StoryMapServer;
  }
}
const formString = (form: FormData, key: string) =>
  form.get(key) as string | undefined;
const readUploadedFileUrls = async (form: FormData) =>
  new Map(
    await Promise.all(
      form
        .getAll('files')
        .filter((file): file is File => file instanceof File)
        .map(async file => [file.name, await readAsDataURL(file)] as const)
    )
  );
const applyUploadedMedia = (
  configuration: Record<string, unknown>,
  dataUrls: Map<string, string>
) => {
  const replace = (item: any) => {
    const url = dataUrls.get(item?.contentId);
    if (!url) {
      return item;
    }
    const { contentId: _contentId, ...rest } = item;
    return { ...rest, url, signedUrl: url };
  };
  const next = structuredClone(configuration);
  (next.chapters as any[] | undefined)?.forEach(chapter => {
    if (Array.isArray(chapter?.mediaItems)) {
      chapter.mediaItems = chapter.mediaItems.map(replace);
    }
  });
  if (next.featuredImage) {
    next.featuredImage = replace(next.featuredImage);
  }
  return next;
};
const parseConfiguration = (raw: string | undefined) =>
  JSON.parse(raw ?? '{}') as Record<string, unknown>;
const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const notFound = (message: string) => ({ errors: [{ message }] });
export const createStoryMapServer = (
  options: { user?: UserNode } = {}
): StoryMapServer => {
  const user = options.user ?? createTestUser();
  const creator = { lastName: user.lastName, firstName: user.firstName };
  const createdBy = { id: user.id, ...creator };
  const records: StoryMapServer['records'] = { storyMap: null, layers: [] };
  let sharedDataEntry: Record<string, any> | null = null;
  let uploadedGeojson = '';
  let saves = 0;
  const storyMapResponse = ({ storyMapId, ...record }: any) => ({
    ...record,
    story_map_id: storyMapId,
    featured: false,
    published_at: null,
    is_published: false,
    created_by: String(user.id),
  });
  const storyMapNode = (record: any) => ({
    ...record,
    configuration: JSON.stringify(record.configuration),
    isPublished: false,
    publishedAt: null,
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
    createdBy: user,
    membershipList: { memberships: { edges: [] } },
  });
  const addStoryMap = async (request: RestRequest) => {
    const form = request.body as FormData;
    const title = formString(form, 'title') ?? 'Untitled';
    const record = {
      id: STORY_MAP_ID,
      storyMapId: STORY_MAP_PUBLIC_ID,
      slug: slugify(title),
      title,
      configuration: applyUploadedMedia(
        parseConfiguration(formString(form, 'configuration')),
        await readUploadedFileUrls(form)
      ),
    };
    records.storyMap = record;
    saves += 1;
    return storyMapResponse(record);
  };
  const updateStoryMap = async (request: RestRequest) => {
    const form = request.body as FormData;
    const record = records.storyMap;
    if (!record || record.id !== formString(form, 'id')) {
      return notFound('Story map not found.');
    }
    const title = formString(form, 'title');
    if (title !== undefined) {
      record.title = title;
    }
    record.configuration = applyUploadedMedia(
      parseConfiguration(formString(form, 'configuration')),
      await readUploadedFileUrls(form)
    );
    saves += 1;
    return storyMapResponse(record);
  };
  const uploadSharedDataFile = async (request: RestRequest) => {
    const form = request.body as FormData;
    const dataFile = form.get('data_file');
    const file = dataFile instanceof File ? dataFile : null;
    const geojson = (uploadedGeojson = file ? await file.text() : '');
    const entry = {
      id: DATA_ENTRY_ID,
      name: formString(form, 'name') ?? 'dataset',
      description: formString(form, 'description') ?? '',
      entryType: 'file',
      resourceType: file?.name.split('.').pop()?.toLowerCase() || 'geojson',
      url: `data:application/geo+json,${encodeURIComponent(geojson)}`,
      size: file?.size ?? 0,
    };
    sharedDataEntry = entry;
    const targetId = formString(form, 'target_id');
    return {
      ...entry,
      createdBy: String(user.id),
      sharedResources: targetId ? [targetId] : [],
    };
  };
  const fetchStoryMapForm = () => {
    const record = records.storyMap;
    if (!record) {
      return notFound('Story map not found.');
    }
    return { storyMaps: { edges: [{ node: storyMapNode(record) }] } };
  };
  const visualizationConfigs = () => ({
    storyMapConfigs: {
      edges: records.layers.map(layer => ({
        node: { ...layer, owner: { __typename: 'StoryMapNode' } },
      })),
    },
  });
  const dataEntryWithGeojson = (variables?: GraphQLVariables) => {
    const entry = sharedDataEntry;
    if (!entry || entry.id !== variables?.id) {
      return notFound('Data entry not found.');
    }
    return {
      dataEntry: {
        ...entry,
        entryType: 'FILE',
        createdAt: FIXED_DATE,
        createdBy,
        geojson: uploadedGeojson,
      },
    };
  };
  const addMapLayer = (variables?: GraphQLVariables) => {
    const input = (variables?.input ?? {}) as Record<string, any>;
    const entry = sharedDataEntry;
    if (!entry || entry.id !== input.dataEntryId) {
      return notFound('Data entry not found.');
    }
    const title = input.title ?? '';
    const layer = {
      id: MAP_LAYER_ID,
      title,
      description: input.description ?? '',
      slug: slugify(title),
      readableId: 'layer00001',
      mapboxTilesetId: null,
      mapboxTilesetStatus: 'PENDING',
      geojsonSignedUrl: entry.url,
      configuration: String(input.configuration ?? '{}'),
      createdAt: FIXED_DATE,
      createdBy,
      dataEntry: {
        name: entry.name,
        resourceType: entry.resourceType,
        createdBy: creator,
        sharedResources: { edges: [] },
      },
    };
    records.layers.push(layer);
    return {
      addVisualizationConfig: { visualizationConfig: layer, errors: null },
    };
  };
  const handlers: ApiFixtures = {
    rest: {
      '/story-map/add/': addStoryMap,
      '/story-map/update/': updateStoryMap,
      '/shared-data/upload/': uploadSharedDataFile,
    },
    fetchStoryMapForm,
    visualizationConfigs,
    dataEntryWithGeojson,
    addMapLayer,
  };
  return {
    user,
    handlers,
    get saves() {
      return saves;
    },
    records,
  };
};
