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

// Landscape profile form. Story id: `landscape-form/Form`.
//
// `ProfileStep` is the static-prop half of `ProfileUpdate`: the page-level
// component reads the route + redux and fetches `landscapesToUpdate` and
// `taxonomyTerms`, while `ProfileStep` takes the landscape values directly.
// Rendering the step avoids duplicating the page's loaders and lets the story
// stay a pure form render; the form still covers the full MUI field set.

import { useVisualReady } from '../fixtures/ready';
import { useStoryStore } from '../fixtures/scenario';

import AppWrappers from 'terraso-web-client/layout/AppWrappers';
import PageContainer from 'terraso-web-client/layout/PageContainer';
import rules from 'terraso-web-client/permissions/rules';
import ProfileStep from 'terraso-web-client/landscape/components/LandscapeForm/ProfileStep';

import theme from 'terraso-web-client/theme';

const term = (type: string, value: string) => ({
  type,
  valueOriginal: value,
  valueEn: value,
  valueEs: value,
});

const LANDSCAPE = {
  id: 'landscape-test-id',
  slug: 'test-landscape',
  name: 'Test Landscape',
  description:
    'A landscape profile used by the screenshot regression test suite to exercise the form layout.',
  email: 'info@terraso.org',
  website: 'https://www.terraso.org',
  location: 'EC',
  areaTypes: ['rural', 'peri-urban'],
  population: 120000,
  taxonomyTypeTerms: {
    ECOSYSTEM_TYPE: [
      term('ECOSYSTEM_TYPE', 'Andean páramo'),
      term('ECOSYSTEM_TYPE', 'Montane forest'),
    ],
    LANGUAGE: [term('LANGUAGE', 'Spanish')],
    LIVELIHOOD: [term('LIVELIHOOD', 'Crop farming')],
    AGRICULTURAL_PRODUCTION_METHOD: [
      term('AGRICULTURAL_PRODUCTION_METHOD', 'Agroforestry'),
    ],
    COMMODITY: [term('COMMODITY', 'Coffee')],
  },
};

const noop = () => {};

const LandscapeFormStory = () => {
  const store = useStoryStore();
  useVisualReady();

  return (
    <AppWrappers store={store} theme={theme} permissionsRules={rules}>
      <PageContainer>
        <ProfileStep
          landscape={LANDSCAPE}
          isNew={false}
          onCancel={noop}
          onSave={noop}
        />
      </PageContainer>
    </AppWrappers>
  );
};

export const Form = LandscapeFormStory;
