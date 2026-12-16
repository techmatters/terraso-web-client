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

// Stateful in-memory story map backend for the screenshot gallery. It handles
// the REST endpoints and GraphQL operations exercised by the story map editor
// flow (create, load, save draft, media and map layer uploads) and returns the
// shapes the app expects. The rest of the API fixtures remain static (see
// `fixtures/api.ts`).

import type { ApiFixtures, GraphQLVariables, RestRequest } from './api';
import { UserNode } from 'terraso-web-client/terrasoApi/shared/graphqlSchema/graphql';
import {
  createTestStoryMap,
  createTestStoryMapConfig,
} from 'terraso-web-client/tests/data/storyMap';
import { createTestUser } from 'terraso-web-client/tests/data/user';

const FIXED_DATE = '2026-01-01T00:00:00.000Z';
const FLOW_GEOJSON_URL = '/map/flow-points.geojson';

type StoryMapConfiguration = Record<string, unknown>;

type UploadedFile = {
  name: string;
  type: string;
  size: number;
};

export type StoryMapServerRecord = {
  id: string;
  storyMapId: string;
  slug: string;
  title: string;
  configuration: StoryMapConfiguration;
  createdBy: UserNode;
  isPublished: boolean;
  publishedAt: string | null;
  featured: boolean;
  uploadedFiles: UploadedFile[];
};

type SharedDataEntryRecord = {
  node: Record<string, unknown>;
  geojson: string;
  targetId?: string;
  targetType?: string;
};

type MapLayerRecord = Record<string, unknown>;

export type StoryMapServer = {
  user: UserNode;
  handlers: ApiFixtures;
  getStoryMaps: () => StoryMapServerRecord[];
  getStoryMap: (key?: string) => StoryMapServerRecord | undefined;
  getSharedDataEntries: () => Record<string, unknown>[];
  getMapLayers: () => MapLayerRecord[];
};

const asFormData = (body: unknown): FormData | null =>
  typeof FormData !== 'undefined' && body instanceof FormData ? body : null;

const formString = (form: FormData | null, key: string) => {
  const value = form?.get(key);
  return typeof value === 'string' ? value : undefined;
};

const isFile = (value: unknown): value is File =>
  typeof File !== 'undefined' && value instanceof File;

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const replaceMediaItem = (
  item: unknown,
  fileUrls: Map<string, string>
): unknown => {
  if (!item || typeof item !== 'object') {
    return item;
  }
  const media = item as Record<string, unknown>;
  const contentId = media.contentId;
  if (typeof contentId !== 'string' || !fileUrls.has(contentId)) {
    return media;
  }
  const { contentId: _contentId, ...rest } = media;
  return { ...rest, signedUrl: fileUrls.get(contentId) };
};

const applyUploadedMedia = (
  configuration: StoryMapConfiguration,
  fileUrls: Map<string, string>
): StoryMapConfiguration => {
  if (fileUrls.size === 0) {
    return configuration;
  }

  const next = structuredClone(configuration);
  if (Array.isArray(next.chapters)) {
    next.chapters = next.chapters.map(chapter => {
      if (!chapter || typeof chapter !== 'object') {
        return chapter;
      }
      const chapterRecord = chapter as StoryMapConfiguration;
      if (!Array.isArray(chapterRecord.mediaItems)) {
        return chapterRecord;
      }
      return {
        ...chapterRecord,
        mediaItems: chapterRecord.mediaItems.map(item =>
          replaceMediaItem(item, fileUrls)
        ),
      };
    });
  }
  if (next.featuredImage) {
    next.featuredImage = replaceMediaItem(next.featuredImage, fileUrls);
  }
  return next;
};

const collectMediaNames = (configuration: StoryMapConfiguration) => {
  const names = new Map<string, string>();
  if (!Array.isArray(configuration.chapters)) {
    return names;
  }
  configuration.chapters.forEach(chapter => {
    if (!chapter || typeof chapter !== 'object') {
      return;
    }
    const mediaItems = (chapter as StoryMapConfiguration).mediaItems;
    if (!Array.isArray(mediaItems)) {
      return;
    }
    mediaItems.forEach(item => {
      if (!item || typeof item !== 'object') {
        return;
      }
      const media = item as StoryMapConfiguration;
      if (
        typeof media.contentId === 'string' &&
        typeof media.filename === 'string'
      ) {
        names.set(media.contentId, media.filename);
      }
    });
  });
  return names;
};

export const createStoryMapServer = (
  options: {
    user?: UserNode;
  } = {}
): StoryMapServer => {
  const user = options.user ?? createTestUser();
  const baseStoryMap = createTestStoryMap();
  const defaultConfig =
    createTestStoryMapConfig() as unknown as StoryMapConfiguration;

  const storyMaps = new Map<string, StoryMapServerRecord>();
  const storyMapLookup = new Map<string, string>();
  const sharedDataEntries = new Map<string, SharedDataEntryRecord>();
  const mapLayers = new Map<string, MapLayerRecord>();

  let storyMapCounter = 0;
  let dataEntryCounter = 0;
  let mapLayerCounter = 0;

  const cloneDefaultConfig = () =>
    JSON.parse(JSON.stringify(defaultConfig)) as StoryMapConfiguration;

  const parseConfiguration = (
    raw: string | undefined
  ): StoryMapConfiguration => {
    if (!raw) {
      return cloneDefaultConfig();
    }
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object'
        ? (parsed as StoryMapConfiguration)
        : cloneDefaultConfig();
    } catch {
      return cloneDefaultConfig();
    }
  };

  const readUploadedFiles = async (form: FormData | null) => {
    const entries = form?.getAll('files') ?? [];
    const files = entries.filter(isFile);
    const dataUrls = new Map<string, string>();
    await Promise.all(
      files.map(async file => {
        dataUrls.set(file.name, await fileToDataUrl(file));
      })
    );
    return { files, dataUrls };
  };

  const toUploadedFiles = (
    files: File[],
    configuration: StoryMapConfiguration
  ): UploadedFile[] => {
    const mediaNames = collectMediaNames(configuration);
    return files.map(file => ({
      name: mediaNames.get(file.name) ?? file.name,
      type: file.type,
      size: file.size,
    }));
  };

  const storyMapNode = (record: StoryMapServerRecord) => ({
    ...baseStoryMap,
    id: record.id,
    storyMapId: record.storyMapId,
    slug: record.slug,
    title: record.title,
    configuration: JSON.stringify(record.configuration),
    publishedConfiguration: record.isPublished
      ? JSON.stringify(record.configuration)
      : null,
    createdBy: record.createdBy,
    isPublished: record.isPublished,
    publishedAt: record.publishedAt,
    featured: record.featured,
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
  });

  const storyMapResponse = (record: StoryMapServerRecord) => ({
    id: record.id,
    title: record.title,
    story_map_id: record.storyMapId,
    slug: record.slug,
    featured: record.featured,
    published_at: record.publishedAt,
    configuration: structuredClone(record.configuration),
    is_published: record.isPublished,
    files: record.uploadedFiles.map(file => file.name),
  });

  const findStoryMap = ({
    id,
    slug,
    storyMapId,
  }: {
    id?: string;
    slug?: string;
    storyMapId?: string;
  }) => {
    if (id && storyMaps.has(id)) {
      return storyMaps.get(id);
    }
    if (storyMapId) {
      const idByStoryMapId = storyMapLookup.get(`storyMapId:${storyMapId}`);
      if (idByStoryMapId && storyMaps.has(idByStoryMapId)) {
        return storyMaps.get(idByStoryMapId);
      }
    }
    if (slug) {
      const idBySlug = storyMapLookup.get(`slug:${slug}`);
      if (idBySlug && storyMaps.has(idBySlug)) {
        return storyMaps.get(idBySlug);
      }
    }
    return undefined;
  };

  const rememberStoryMap = (record: StoryMapServerRecord) => {
    storyMaps.set(record.id, record);
    storyMapLookup.set(`storyMapId:${record.storyMapId}`, record.id);
    storyMapLookup.set(`slug:${record.slug}`, record.id);
  };

  const addStoryMap = async (request: RestRequest) => {
    const form = asFormData(request.body);
    const title = formString(form, 'title') ?? 'Untitled';
    const publish = formString(form, 'publish') === 'true';
    const submittedConfig = parseConfiguration(
      formString(form, 'configuration')
    );
    const { files, dataUrls } = await readUploadedFiles(form);
    const configuration = applyUploadedMedia(submittedConfig, dataUrls);

    storyMapCounter += 1;
    const suffix = storyMapCounter === 1 ? '' : `-${storyMapCounter}`;
    const id = `flow-story-map-${storyMapCounter}`;
    const storyMapId = `flow-story-map-${storyMapCounter}`;
    const slug = `flow-story-map${suffix}`;
    const record: StoryMapServerRecord = {
      id,
      storyMapId,
      slug,
      title,
      configuration,
      createdBy: user,
      isPublished: publish,
      publishedAt: publish ? FIXED_DATE : null,
      featured: false,
      uploadedFiles: toUploadedFiles(files, submittedConfig),
    };
    rememberStoryMap(record);
    return storyMapResponse(record);
  };

  const updateStoryMap = async (request: RestRequest) => {
    const form = asFormData(request.body);
    const id = formString(form, 'id');
    const record = id ? storyMaps.get(id) : undefined;
    if (!record) {
      return { error: { detail: 'Story map not found.' } };
    }

    if (formString(form, 'unpublish') === 'true') {
      record.isPublished = false;
      record.publishedAt = null;
      return storyMapResponse(record);
    }

    const title = formString(form, 'title');
    if (title !== undefined) {
      record.title = title;
    }
    const publish = formString(form, 'publish') === 'true';
    const submittedConfig = parseConfiguration(
      formString(form, 'configuration')
    );
    const { files, dataUrls } = await readUploadedFiles(form);
    record.configuration = applyUploadedMedia(submittedConfig, dataUrls);
    record.uploadedFiles = [
      ...record.uploadedFiles,
      ...toUploadedFiles(files, submittedConfig),
    ];
    record.isPublished = publish;
    if (publish && !record.publishedAt) {
      record.publishedAt = FIXED_DATE;
    } else if (!publish) {
      record.publishedAt = null;
    }
    return storyMapResponse(record);
  };

  const uploadSharedDataFile = async (request: RestRequest) => {
    const form = asFormData(request.body);
    const name = formString(form, 'name') ?? 'dataset';
    const dataFile = form?.get('data_file');
    const file = isFile(dataFile) ? dataFile : null;
    const filename = file?.name ?? name;
    const extension = filename.includes('.')
      ? filename.split('.').pop()?.toLowerCase()
      : undefined;
    const resourceType = extension || 'geojson';

    let geojson = '';
    if (file && resourceType === 'geojson') {
      geojson = await file.text();
    }

    dataEntryCounter += 1;
    const id = `flow-data-entry-${dataEntryCounter}`;
    const node: Record<string, unknown> = {
      id,
      name,
      description: formString(form, 'description') ?? '',
      entryType: 'FILE',
      resourceType,
      url: `/shared-data/${id}`,
      size: file?.size ?? 0,
      createdAt: FIXED_DATE,
      createdBy: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      visualizations: { edges: [] },
    };
    sharedDataEntries.set(id, {
      node,
      geojson,
      targetId: formString(form, 'target_id'),
      targetType: formString(form, 'target_type'),
    });
    return node;
  };

  const fetchStoryMapForm = (variables?: GraphQLVariables) => {
    const record = findStoryMap({
      slug: typeof variables?.slug === 'string' ? variables.slug : undefined,
      storyMapId:
        typeof variables?.storyMapId === 'string'
          ? variables.storyMapId
          : undefined,
    });
    return {
      storyMaps: {
        edges: record ? [{ node: storyMapNode(record) }] : [],
      },
    };
  };

  const visualizationConfigs = () => ({
    storyMapConfigs: {
      edges: [...mapLayers.values()].map(node => ({
        node: { ...node, owner: { __typename: 'StoryMapNode' } },
      })),
    },
    landscapeConfigs: { edges: [] },
    groupConfigs: { edges: [] },
    myGroups: { edges: [] },
    myLandscapes: { edges: [] },
  });

  const dataEntryWithGeojson = (variables?: GraphQLVariables) => {
    const id = typeof variables?.id === 'string' ? variables.id : '';
    const entry = sharedDataEntries.get(id);
    if (!entry) {
      return { dataEntry: null };
    }
    return {
      dataEntry: {
        ...entry.node,
        geojson: entry.geojson,
      },
    };
  };

  const addMapLayer = (variables?: GraphQLVariables) => {
    const input =
      variables?.input && typeof variables.input === 'object'
        ? (variables.input as Record<string, unknown>)
        : {};
    const configuration =
      typeof input.configuration === 'string'
        ? input.configuration
        : JSON.stringify(input.configuration ?? {});
    const dataEntryId =
      typeof input.dataEntryId === 'string' ? input.dataEntryId : '';
    const dataEntry = sharedDataEntries.get(dataEntryId)?.node;

    mapLayerCounter += 1;
    const id = `flow-map-layer-${mapLayerCounter}`;
    const title = typeof input.title === 'string' ? input.title : '';
    const layer: MapLayerRecord = {
      id,
      title,
      description:
        typeof input.description === 'string' ? input.description : '',
      slug: `flow-map-layer-${mapLayerCounter}`,
      readableId: `flow-map-layer-${mapLayerCounter}`,
      mapboxTilesetId: null,
      mapboxTilesetStatus: 'PENDING',
      geojsonSignedUrl: FLOW_GEOJSON_URL,
      configuration,
      createdAt: FIXED_DATE,
      createdBy: {
        lastName: user.lastName,
        firstName: user.firstName,
      },
      dataEntry: {
        name: dataEntry?.name ?? 'dataset',
        resourceType: dataEntry?.resourceType ?? 'geojson',
        createdBy: {
          lastName: user.lastName,
          firstName: user.firstName,
        },
        sharedResources: { edges: [] },
      },
    };
    mapLayers.set(id, layer);
    return {
      addVisualizationConfig: {
        visualizationConfig: layer,
        errors: null,
      },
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
    getStoryMaps: () => [...storyMaps.values()],
    getStoryMap: key =>
      key
        ? (findStoryMap({ id: key }) ??
          findStoryMap({ slug: key }) ??
          findStoryMap({ storyMapId: key }))
        : [...storyMaps.values()][0],
    getSharedDataEntries: () =>
      [...sharedDataEntries.values()].map(entry => entry.node),
    getMapLayers: () => [...mapLayers.values()],
  };
};
