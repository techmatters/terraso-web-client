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

import i18n from 'i18next';
import _ from 'lodash/fp';
import {
  extractAccountMembership,
  extractMembership,
  extractMemberships,
} from 'terraso-client-shared/collaboration/membershipsUtils';
import * as terrasoApi from 'terraso-client-shared/terrasoApi/api';
import { StoryMapMetadataFieldsFragmentDoc } from 'terraso-web-client/terrasoApi/shared/graphqlSchema/graphql';
import { graphql } from 'terraso-web-client/terrasoApi/shared/graphqlSchema/index';

import { TILESET_STATUS_READY } from 'terraso-web-client/sharedData/sharedDataConstants';
import {
  compareStoryMapsByUpdatedAt,
  extractStoryMap,
  getStoryMapConfig,
  getStoryMapMediaContentIds,
  normalizeStoryMapConfig,
} from 'terraso-web-client/storyMap/storyMapUtils';

const normalizeUpdatedStoryMap = (storyMap, response = {}) => {
  const configuration = response.configuration || storyMap.config;

  return {
    id: response.id,
    title: response.title,
    storyMapId: response.story_map_id,
    slug: response.slug,
    featured: response.featured,
    publishedAt: response.published_at,
    configuration,
    config: getStoryMapConfig({ configuration }),
    isPublished: response.is_published,
  };
};

export const fetchUserStoryMaps = (params, currentUser) => {
  return terrasoApi
    .requestGraphQL(
      `
        query userStoryMapsHome($accountEmail: String!) {
          userStoryMaps: storyMaps(memberships_User_Email: $accountEmail) {
            edges {
              node {
                ...storyMapMetadataFields
              }
            }
          }
        }
        ${StoryMapMetadataFieldsFragmentDoc}
      `,
      { accountEmail: currentUser.email }
    )
    .then(response => ({
      userStoryMaps: _.getOr([], 'userStoryMaps.edges', response)
        .map(_.get('node'))
        .map(extractStoryMap)
        .sort(compareStoryMapsByUpdatedAt),
    }));
};

// django-filter ignores an empty slug, so select the exact identity locally.
const matchingStoryMap = (response, slug) =>
  _.getOr([], 'storyMaps.edges', response)
    .map(_.get('node'))
    .find(storyMap => storyMap?.slug === slug);

export const fetchStoryMap = ({ slug = '', storyMapId }) => {
  const query = graphql(`
    query fetchStoryMap($slug: String, $storyMapId: String!) {
      storyMaps(slug: $slug, storyMapId: $storyMapId) {
        edges {
          node {
            ...storyMapPublishedFields
            membershipList {
              ...collaborationMemberships
              ...accountCollaborationMembership
            }
          }
        }
      }
    }
  `);
  return terrasoApi
    .requestGraphQL(query, { slug, storyMapId })
    .then(response => matchingStoryMap(response, slug))
    .then(storyMap => storyMap || Promise.reject('not_found'))
    .then(storyMap => ({
      ..._.omit(['membershipList', 'configuration'], storyMap),
      config: normalizeStoryMapConfig(
        storyMap.publishedConfiguration
          ? JSON.parse(storyMap.publishedConfiguration)
          : JSON.parse(storyMap.configuration)
      ),
      memberships: extractMemberships(storyMap.membershipList),
      accountMembership: extractAccountMembership(storyMap.membershipList),
    }));
};

export const fetchStoryMapForm = ({ slug = '', storyMapId }) => {
  const query = graphql(`
    query fetchStoryMapForm($slug: String, $storyMapId: String!) {
      storyMaps(slug: $slug, storyMapId: $storyMapId) {
        edges {
          node {
            ...storyMapFields
            membershipList {
              ...collaborationMemberships
              ...accountCollaborationMembership
            }
          }
        }
      }
    }
  `);
  return terrasoApi
    .requestGraphQL(query, { slug, storyMapId })
    .then(response => matchingStoryMap(response, slug))
    .then(storyMap => storyMap || Promise.reject('not_found'))
    .then(storyMap => ({
      ..._.omit(['membershipList', 'configuration'], storyMap),
      config: normalizeStoryMapConfig(JSON.parse(storyMap.configuration)),
      memberships: extractMemberships(storyMap.membershipList),
      accountMembership: extractAccountMembership(storyMap.membershipList),
    }));
};

const generateValidTitle = inputTitle =>
  _.isEmpty(inputTitle) ? i18n.t('storyMap.form_untitled') : inputTitle.trim();

const appendReferencedMediaFiles = (form, config, files) => {
  const referencedIds = getStoryMapMediaContentIds(config);
  Object.entries(files).forEach(([fileId, { file }]) => {
    if (referencedIds.has(fileId)) {
      form.append('files', file, fileId);
    }
  });
};

export const addStoryMap = async ({ storyMap, files }) => {
  const path = '/story-map/add/';

  const storyMapForm = new FormData();
  const title = _.get('config.title', storyMap);
  storyMapForm.append('title', generateValidTitle(title));
  storyMapForm.append('publish', storyMap.publish);
  storyMapForm.append(
    'configuration',
    JSON.stringify(normalizeStoryMapConfig(storyMap.config))
  );
  appendReferencedMediaFiles(storyMapForm, storyMap.config, files);

  const jsonResponse = await terrasoApi.request({ path, body: storyMapForm });

  if (_.has('error', jsonResponse)) {
    await Promise.reject(Object.values(jsonResponse.error).join('. '));
  }

  return jsonResponse;
};
export const updateStoryMap = async ({ storyMap, files }) => {
  const path = '/story-map/update/';

  const storyMapForm = new FormData();
  storyMapForm.append('id', storyMap.id);
  if (storyMap.unpublish) {
    storyMapForm.append('unpublish', true);
  } else {
    storyMapForm.append(
      'title',
      generateValidTitle(_.getOr('', 'config.title', storyMap))
    );
    storyMapForm.append('publish', storyMap.publish);
    storyMapForm.append(
      'configuration',
      JSON.stringify(normalizeStoryMapConfig(storyMap.config))
    );
  }
  appendReferencedMediaFiles(storyMapForm, storyMap.config, files);

  const jsonResponse = await terrasoApi.request({ path, body: storyMapForm });

  if (_.has('error', jsonResponse)) {
    await Promise.reject(Object.values(jsonResponse.error).join('. '));
  }

  const updatedStoryMap = normalizeUpdatedStoryMap(storyMap, jsonResponse);
  return storyMap.unpublish
    ? _.pick(['id', 'isPublished', 'publishedAt'], updatedStoryMap)
    : updatedStoryMap;
};

export const deleteStoryMap = ({ storyMap }) => {
  const query = graphql(`
    mutation deleteStoryMap($id: ID!) {
      deleteStoryMap(input: { id: $id }) {
        storyMap {
          id
        }
        errors
      }
    }
  `);
  return terrasoApi.requestGraphQL(query, {
    id: storyMap.id,
  });
};

export const addMemberships = ({ storyMap, emails, userRole }) => {
  const query = graphql(`
    mutation addMemberships($input: StoryMapMembershipSaveMutationInput!) {
      saveStoryMapMembership(input: $input) {
        memberships {
          ...collaborationMembershipFields
        }
        errors
      }
    }
  `);

  return terrasoApi
    .requestGraphQL(query, {
      input: {
        storyMapId: storyMap.storyMapId,
        storyMapSlug: storyMap.slug,
        userEmails: emails,
        userRole,
      },
    })
    .then(_.get('saveStoryMapMembership.memberships'))
    .then(response =>
      response.map(membership => extractMembership(membership))
    );
};

export const deleteMembership = ({ storyMap, membership }) => {
  const query = graphql(`
    mutation deleteMembership($input: StoryMapMembershipDeleteMutationInput!) {
      deleteStoryMapMembership(input: $input) {
        membership {
          id
        }
        errors
      }
    }
  `);

  return terrasoApi
    .requestGraphQL(query, {
      input: {
        id: membership.membershipId,
        storyMapId: storyMap.storyMapId,
        storyMapSlug: storyMap.slug,
      },
    })
    .then(_.get('deleteStoryMapMembership.membership'));
};

export const approveMembership = ({ membership }, currentUser) => {
  const query = graphql(`
    mutation approveMembership(
      $accountEmail: String!
      $input: StoryMapMembershipApproveMutationInput!
    ) {
      approveStoryMapMembership(input: $input) {
        membership {
          id
        }
        storyMap {
          ...storyMapMetadataFields
        }
        errors
      }
    }
  `);

  return terrasoApi
    .requestGraphQL(query, {
      input: {
        membershipId: membership.membershipId,
      },
      accountEmail: currentUser.email,
    })
    .then(response => ({
      membership: response.approveStoryMapMembership.membership,
      storyMap: extractStoryMap(response.approveStoryMapMembership.storyMap),
    }));
};

export const approveMembershipToken = ({ membership, token, accountEmail }) => {
  const query = graphql(`
    mutation approveMembershipToken(
      $accountEmail: String!
      $input: StoryMapMembershipApproveTokenMutationInput!
    ) {
      approveStoryMapMembershipToken(input: $input) {
        membership {
          id
        }
        storyMap {
          ...storyMapMetadataFields
        }
        errors
      }
    }
  `);

  return terrasoApi
    .requestGraphQL(query, {
      input: {
        inviteToken: token,
      },
      accountEmail,
    })
    .then(response => response.approveStoryMapMembershipToken)
    .then(response => ({
      membership: response.membership,
      storyMap: extractStoryMap(response.storyMap),
    }));
};

export const addMapLayer = ({
  title,
  description,
  ownerId,
  ownerType,
  selectedFile,
  visualizationConfig,
}) => {
  const query = graphql(`
    mutation addMapLayer($input: VisualizationConfigAddMutationInput!) {
      addVisualizationConfig(input: $input) {
        visualizationConfig {
          ...visualizationConfigWithConfiguration
          dataEntry {
            name
            resourceType
            createdBy {
              lastName
              firstName
            }
            sharedResources {
              edges {
                node {
                  target {
                    ... on GroupNode {
                      name
                      membershipList {
                        membershipType
                      }
                    }
                    ... on LandscapeNode {
                      name
                    }
                  }
                }
              }
            }
          }
          slug
          readableId
        }
        errors
      }
    }
  `);
  const configuration = JSON.stringify(
    _.omit('selectedFile', visualizationConfig)
  );
  return terrasoApi
    .requestGraphQL(query, {
      input: {
        title,
        description,
        configuration,
        dataEntryId: selectedFile.id,
        ownerId,
        ownerType,
      },
    })
    .then(_.get('addVisualizationConfig.visualizationConfig'))
    .then(({ configuration, ...rest }) => ({
      ...rest,
      ...JSON.parse(configuration),
      ownerType: 'StoryMapNode',
    }));
};

export const fetchDataLayers = ({ ownerId, email }) => {
  const query = graphql(`
    query visualizationConfigs($ownerId: UUID!, $email: String!) {
      storyMapConfigs: visualizationConfigs(ownerObjectId: $ownerId) {
        edges {
          node {
            ...visualizationConfigWithStoryMapContext
          }
        }
      }
      # The backend scopes visualizationConfigs to the current user's
      # APPROVED memberships (get_queryset in backend
      # visualization_config.py), so the tabs only ever list layers from the
      # user's own groups/landscapes. The myGroups/myLandscapes aliases exist
      # anyway to drive TAB VISIBILITY (member vs not), not layer filtering:
      # an empty groupConfigs list cannot distinguish "member with no maps"
      # from "not a member", and the per-tab empty-state copy depends on that
      # distinction. The inner membershipStatus: APPROVED filter keeps tab
      # visibility aligned with the backend's APPROVED-only scoping (the root
      # memberships_Email filter matches pending memberships too).
      landscapeConfigs: visualizationConfigs(
        dataEntry_SharedResources_TargetContentType: "landscape"
      ) {
        edges {
          node {
            ...visualizationConfigWithStoryMapContext
          }
        }
      }
      groupConfigs: visualizationConfigs(
        dataEntry_SharedResources_TargetContentType: "group"
      ) {
        edges {
          node {
            ...visualizationConfigWithStoryMapContext
          }
        }
      }
      myGroups: groups(memberships_Email: $email) {
        edges {
          node {
            membershipList {
              memberships(user_Email_In: [$email], membershipStatus: APPROVED) {
                edges {
                  node {
                    id
                  }
                }
              }
            }
          }
        }
      }
      myLandscapes: landscapes(membershipList_Memberships_User_Email: $email) {
        edges {
          node {
            membershipList {
              memberships(user_Email_In: [$email], membershipStatus: APPROVED) {
                edges {
                  node {
                    id
                  }
                }
              }
            }
          }
        }
      }
    }
  `);
  return terrasoApi.requestGraphQL(query, { ownerId, email }).then(lists => ({
    list: [
      ...(lists.storyMapConfigs?.edges || []),
      ...(lists.landscapeConfigs?.edges || []),
      ...(lists.groupConfigs?.edges || []),
    ]
      .filter(
        // Omit map layers that can never render: no S3 GeoJSON and no ready
        // Mapbox tileset (e.g. legacy VCs whose conversion failed). Attaching
        // one would only produce a blank layer.
        entry =>
          entry.node.geojsonSignedUrl ||
          entry.node.mapboxTilesetStatus === TILESET_STATUS_READY
      )
      .map(entry => ({
        ..._.omit(['configuration', 'owner'], entry.node),
        tilesetId: entry.node.mapboxTilesetId,
        geojsonSignedUrl: entry.node.geojsonSignedUrl,
        ownerType: entry.node.owner?.__typename,
        ...JSON.parse(entry.node.configuration),
      })),
    hasGroups: lists.myGroups?.edges?.some(
      edge => edge.node?.membershipList?.memberships?.edges?.length > 0
    ),
    hasLandscapes: lists.myLandscapes?.edges?.some(
      edge => edge.node?.membershipList?.memberships?.edges?.length > 0
    ),
  }));
};
