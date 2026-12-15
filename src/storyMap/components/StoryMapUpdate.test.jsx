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

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from 'terraso-web-client/tests/utils';
import _ from 'lodash/fp';
import * as terrasoApi from 'terraso-client-shared/terrasoApi/api';
import { mockTerrasoAPIrequestGraphQL } from 'terraso-web-client/tests/apiUtils';
import { changeCombobox } from 'terraso-web-client/tests/uiUtils';

import i18n from 'terraso-web-client/localization/i18n';
import { useAnalytics } from 'terraso-web-client/monitoring/analytics';
import PublicationButton from 'terraso-web-client/storyMap/components/StoryMapForm/PublicationButton';
import { StoryMapConfigContextProvider } from 'terraso-web-client/storyMap/components/StoryMapForm/storyMapConfigContext';
import StoryMapUpdate from 'terraso-web-client/storyMap/components/StoryMapUpdate';
import { MEMBERSHIP_ROLE_EDITOR } from 'terraso-web-client/storyMap/storyMapConstants';

jest.mock('terraso-client-shared/terrasoApi/api');
jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useParams: () => ({ storyMapId: 'c4411282', slug: 'test-slug' }),
}));

let mockShowChapterEditor = false;

jest.mock(
  'terraso-web-client/common/components/RichTextEditor/index',
  () => props => (
    <input
      type="text"
      aria-label={props.label}
      value={props.value}
      onChange={event => props.onChange(event.target.value)}
    />
  )
);

jest.mock('terraso-web-client/storyMap/components/StoryMap', () => props => {
  const { ChapterComponent, TitleComponent, config } = props;

  return (
    <>
      {TitleComponent ? <TitleComponent config={config} /> : null}
      {mockShowChapterEditor && ChapterComponent ? (
        <ChapterComponent record={config.chapters[1]} />
      ) : null}
      <div>Test</div>
    </>
  );
});

jest.mock('terraso-web-client/monitoring/analytics', () => ({
  ...jest.requireActual('terraso-web-client/monitoring/analytics'),
  useAnalytics: jest.fn(),
}));

const CONFIG = {
  title: 'Story Map Title',
  subtitle: 'Story Map Subtitle',
  byline: 'by User',
  chapters: [
    {
      id: 'chapter-1',
      title: 'Chapter 1',
      description: 'Chapter 1 description',
      media: { type: 'image/png', signedUrl: 'https://test.com/image.png' },
    },
    {
      id: 'chapter-2',
      title: 'Chapter 2',
      description: 'Chapter 2 description',
    },
  ],
};

const API_STORY_MAP = {
  id: '2b8b8352-2d41-4c92-9b97-0d5eb019d5ee',
  slug: 'test-slug',
  storyMapId: 'c4411282',
  title: 'Story Map Title',
  configuration: JSON.stringify(CONFIG),
  createdBy: {
    id: 'dc695d00-d6b4-45b2-ab8d-f48206d998da',
    email: 'jose@techmatters.org',
    firstName: 'Pedro',
    lastName: 'Paez',
  },
  membershipList: {
    memberships: {
      totalCount: 2,
      edges: [
        {
          node: {
            id: '08a06380-911e-49ea-b44b-24c7ddafce1f',
            userRole: MEMBERSHIP_ROLE_EDITOR,
            membershipStatus: 'PENDING',
            pendingEmail: 'pending@test.com',
            user: null,
          },
        },
        {
          node: {
            id: '75bdc04e-9bdc-4c46-b8cb-916a93e8f4b8',
            userRole: MEMBERSHIP_ROLE_EDITOR,
            membershipStatus: 'APPROVED',
            pendingEmail: null,
            user: {
              id: '890ac05b-9c38-4e11-987f-8781b441b23f',
              email: 'test@techmatters.org',
              firstName: 'Jose',
              lastName: 'Perez',
            },
          },
        },
      ],
    },
  },
};

const PUBLISHED_API_STORY_MAP = {
  ...API_STORY_MAP,
  isPublished: true,
  publishedAt: '2026-01-01T00:00:00.000000+00:00',
};

const createDeferred = () => {
  let resolve;
  let reject;

  return {
    promise: new Promise((result, error) => {
      resolve = result;
      reject = error;
    }),
    resolve,
    reject,
  };
};

const buildSavedStoryMap = (title, isPublished = false) => ({
  id: API_STORY_MAP.id,
  slug: API_STORY_MAP.slug,
  story_map_id: API_STORY_MAP.storyMapId,
  created_by: API_STORY_MAP.createdBy.id,
  title,
  is_published: isPublished,
  published_at: isPublished ? PUBLISHED_API_STORY_MAP.publishedAt : null,
  featured: false,
  configuration: {
    ...CONFIG,
    title,
  },
});

beforeEach(() => {
  useAnalytics.mockReturnValue({
    trackEvent: jest.fn(),
  });
});

test.each([API_STORY_MAP.id, 'another-map'])(
  'PublicationButton: a remounted control uses processing status for its own map (%s)',
  async pendingMapId => {
    await render(
      <StoryMapConfigContextProvider
        storyMap={PUBLISHED_API_STORY_MAP}
        baseConfig={CONFIG}
      >
        <PublicationButton onPublish={jest.fn()} isPublishing={false} />
      </StoryMapConfigContextProvider>,
      {
        storyMap: {
          unpublish: { [pendingMapId]: { unpublishing: true } },
        },
      }
    );

    expect(
      screen.getByRole('button', { name: 'Publish Changes' })
    ).toHaveProperty('disabled', pendingMapId === API_STORY_MAP.id);
    expect(
      screen.getByRole('button', { name: 'Publication options' })
    ).toHaveProperty('disabled', pendingMapId === API_STORY_MAP.id);
  }
);

const setup = async user => {
  return render(<StoryMapUpdate />, {
    account: {
      currentUser: {
        data: user,
      },
    },
  });
};

test('StoryMapUpdate: Renders editor', async () => {
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: {
      edges: [
        {
          node: API_STORY_MAP,
        },
      ],
    },
  });
  await setup({ id: API_STORY_MAP.createdBy.id });

  expect(
    screen.getByRole('region', { name: 'Story editor Header' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('navigation', { name: 'Chapters sidebar' })
  ).toBeInTheDocument();
  expect(
    within(
      screen.getByRole('region', { name: 'Story editor Header' })
    ).getByRole('heading', { name: 'Story Map Title' })
  ).toBeInTheDocument();
});

test('StoryMapUpdate: Save', async () => {
  const trackEvent = jest.fn();
  useAnalytics.mockReturnValue({
    trackEvent,
  });
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: {
      edges: [
        {
          node: API_STORY_MAP,
        },
      ],
    },
  });
  terrasoApi.request.mockResolvedValue(buildSavedStoryMap(CONFIG.title, true));
  await setup({ id: API_STORY_MAP.createdBy.id });

  const saveButton = screen.getByRole('button', { name: 'Publish' });
  await act(async () => fireEvent.click(saveButton));

  expect(terrasoApi.request).toHaveBeenCalledTimes(1);

  expect(trackEvent).toHaveBeenCalledWith('storymap.publish', {
    props: {
      'ILM Output': 'Landscape Narratives',
      map: '2b8b8352-2d41-4c92-9b97-0d5eb019d5ee',
    },
  });
});

test('StoryMapUpdate: Republish tracks an update event', async () => {
  const trackEvent = jest.fn();
  useAnalytics.mockReturnValue({
    trackEvent,
  });
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: {
      edges: [
        {
          node: PUBLISHED_API_STORY_MAP,
        },
      ],
    },
  });
  terrasoApi.request.mockResolvedValue(buildSavedStoryMap(CONFIG.title, true));
  await setup({ id: PUBLISHED_API_STORY_MAP.createdBy.id });

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Publish Changes' }));
  });

  expect(trackEvent).toHaveBeenCalledWith('storymap.update', {
    props: {
      'ILM Output': 'Landscape Narratives',
      map: PUBLISHED_API_STORY_MAP.id,
    },
  });
});

test.each([false, true])(
  'StoryMapUpdate: unpublish returns to draft without saving configuration (preview: %s)',
  async preview => {
    terrasoApi.requestGraphQL.mockResolvedValue({
      storyMaps: { edges: [{ node: PUBLISHED_API_STORY_MAP }] },
    });
    terrasoApi.request.mockResolvedValue({
      id: API_STORY_MAP.id,
      is_published: false,
      published_at: null,
      configuration: { ...CONFIG, title: 'Older server draft' },
    });
    await setup({ id: API_STORY_MAP.createdBy.id });
    if (preview) {
      fireEvent.click(screen.getByRole('button', { name: 'Preview draft' }));
    }

    fireEvent.click(
      screen.getByRole('button', { name: 'Publication options' })
    );
    expect(screen.getByRole('menuitem', { name: 'Unpublish' })).toHaveStyle({
      paddingTop: '4px',
      paddingBottom: '4px',
      outline: 'none',
    });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Unpublish' }));
    let dialog = screen.getByRole('dialog', {
      name: 'Unpublish "Story Map Title"?',
    });
    expect(terrasoApi.request).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    expect(
      screen.getByRole('button', { name: 'Publish Changes' })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Publication options' })
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Unpublish' }));
    dialog = screen.getByRole('dialog');
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Unpublish' })
      );
    });

    expect(terrasoApi.request).toHaveBeenCalledTimes(1);
    const { path, body } = terrasoApi.request.mock.calls[0][0];
    expect(path).toBe('/story-map/update/');
    expect([...body.entries()]).toEqual([
      ['id', API_STORY_MAP.id],
      ['unpublish', 'true'],
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
    expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Publication options' })
    ).not.toBeInTheDocument();
    expect(
      within(
        screen.getByRole('region', { name: 'Story editor Header' })
      ).getByRole('heading', { name: new RegExp(CONFIG.title) })
    ).toBeInTheDocument();
    expect(screen.queryByText('Older server draft')).not.toBeInTheDocument();
    if (preview) {
      fireEvent.click(screen.getByRole('button', { name: 'Exit Preview' }));
    }
    expect(screen.getByText('Draft')).toBeInTheDocument();
  }
);

test('StoryMapUpdate: failed unpublish keeps the published state and allows retry', async () => {
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: { edges: [{ node: PUBLISHED_API_STORY_MAP }] },
  });
  terrasoApi.request.mockRejectedValue('Unable to unpublish');
  await setup({ id: API_STORY_MAP.createdBy.id });

  fireEvent.click(screen.getByRole('button', { name: 'Publication options' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Unpublish' }));
  await act(async () => {
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Unpublish',
      })
    );
  });

  expect(
    screen.getByRole('button', { name: 'Publish Changes', hidden: true })
  ).toBeEnabled();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Unpublish',
    })
  ).toBeEnabled();
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })
  );
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  );
  expect(
    screen.getByText('Could not unpublish your story map. Please try again.')
  ).toBeInTheDocument();
});

test('StoryMapUpdate: a late draft save cannot restore publication after unpublish', async () => {
  jest.useFakeTimers();
  const draftSave = createDeferred();
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: { edges: [{ node: PUBLISHED_API_STORY_MAP }] },
  });
  terrasoApi.request
    .mockImplementationOnce(() => draftSave.promise)
    .mockResolvedValueOnce({
      id: API_STORY_MAP.id,
      is_published: false,
      published_at: null,
    });
  await setup({ id: API_STORY_MAP.createdBy.id });
  const titleSection = screen.getByRole('region', {
    name: 'Title for: Story Map Title',
  });
  fireEvent.click(
    within(titleSection).getByRole('heading', { name: 'Story Map Title' })
  );
  const titleInput = within(titleSection).getByRole('textbox', {
    name: 'Story map title (Required)',
  });
  fireEvent.change(titleInput, { target: { value: 'Latest draft' } });
  await act(async () => jest.advanceTimersByTime(1500));
  expect(terrasoApi.request).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Publication options' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Unpublish' }));
  await act(async () => {
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Unpublish',
      })
    );
  });
  await act(async () => jest.advanceTimersByTime(500));
  await act(async () => {
    draftSave.resolve(buildSavedStoryMap('Latest draft', true));
  });

  expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
  expect(screen.getByText('Draft')).toBeInTheDocument();
  expect(titleInput).toHaveValue('Latest draft');
  await act(async () => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

test('StoryMapUpdate: stale draft save response does not overwrite newer local edits', async () => {
  jest.useFakeTimers();

  const firstSave = createDeferred();
  const secondSave = createDeferred();

  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: {
      edges: [
        {
          node: API_STORY_MAP,
        },
      ],
    },
  });
  terrasoApi.request
    .mockImplementationOnce(() => firstSave.promise)
    .mockImplementationOnce(() => secondSave.promise);

  await setup({ id: API_STORY_MAP.createdBy.id });

  const titleSection = screen.getByRole('region', {
    name: 'Title for: Story Map Title',
  });

  await act(async () => {
    fireEvent.click(
      within(titleSection).getByRole('heading', { name: 'Story Map Title' })
    );
  });

  const titleInput = within(titleSection).getByRole('textbox', {
    name: 'Story map title (Required)',
  });

  await act(async () => {
    fireEvent.change(titleInput, { target: { value: 'First title' } });
  });

  await act(async () => {
    jest.advanceTimersByTime(1500);
  });

  await waitFor(() => {
    expect(terrasoApi.request).toHaveBeenCalledTimes(1);
  });

  await act(async () => {
    fireEvent.change(titleInput, { target: { value: 'Second title' } });
  });

  await act(async () => {
    jest.advanceTimersByTime(1500);
  });

  await waitFor(() => {
    expect(terrasoApi.request).toHaveBeenCalledTimes(2);
  });

  await act(async () => {
    secondSave.resolve(buildSavedStoryMap('Second title'));
  });

  await waitFor(() => {
    expect(titleInput).toHaveValue('Second title');
  });

  await act(async () => {
    firstSave.resolve(buildSavedStoryMap('First title'));
  });

  await waitFor(() => {
    expect(titleInput).toHaveValue('Second title');
  });

  await act(async () => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
});

const selectChapterFile = async file => {
  fireEvent.click(
    within(
      screen.getByRole('region', { name: 'Chapter: Chapter 2' })
    ).getByRole('button', { name: 'Add media' })
  );
  const dialog = screen.getByRole('dialog', { name: 'Add media' });
  await act(async () => {
    fireEvent.drop(
      within(dialog).getByRole('button', {
        name: /Drag and drop your file here or select one from your device/,
      }),
      {
        dataTransfer: {
          files: [file],
          items: [{ kind: 'file', type: file.type, getAsFile: () => file }],
          types: ['Files'],
        },
      }
    );
  });
  await waitFor(() =>
    expect(
      within(dialog).getByRole('button', { name: 'Add media' })
    ).toBeEnabled()
  );
  return dialog;
};

const readFileText = file =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(file);
  });

test.each([
  'while pending',
  'before snapshot',
  'before a stale response',
  'before a failed response',
  'after cancellation and reselection',
])(
  'StoryMapUpdate: retains an unadded upload selected %s and sends it in the next draft',
  async timing => {
    jest.useFakeTimers();
    mockShowChapterEditor = true;
    const firstSave = createDeferred();
    const uploadSave = createDeferred();
    const file = new File(['selected image bytes'], 'selected.png', {
      type: 'image/png',
    });
    terrasoApi.requestGraphQL.mockResolvedValue({
      storyMaps: { edges: [{ node: API_STORY_MAP }] },
    });
    terrasoApi.request
      .mockImplementationOnce(() => firstSave.promise)
      .mockImplementationOnce(() => uploadSave.promise);
    const view = await setup({ id: API_STORY_MAP.createdBy.id });

    try {
      const titleSection = screen.getByRole('region', {
        name: 'Title for: Story Map Title',
      });
      fireEvent.click(
        within(titleSection).getByRole('heading', { name: CONFIG.title })
      );
      const titleInput = within(titleSection).getByRole('textbox', {
        name: 'Story map title (Required)',
      });
      fireEvent.change(titleInput, { target: { value: 'Draft with upload' } });

      let dialog;
      if (timing === 'before snapshot') {
        dialog = await selectChapterFile(file);
      }
      await act(async () => jest.advanceTimersByTime(1500));
      expect(terrasoApi.request).toHaveBeenCalledTimes(1);
      const firstBody = terrasoApi.request.mock.calls[0][0].body;
      expect(
        JSON.parse(firstBody.get('configuration')).chapters[1].mediaItems
      ).toEqual([]);
      expect(firstBody.getAll('files')).toHaveLength(0);
      if (timing === 'before a stale response') {
        fireEvent.change(titleInput, { target: { value: 'Newer draft' } });
      }
      if (timing !== 'before snapshot') {
        const selected =
          timing === 'after cancellation and reselection'
            ? new File(['cancelled'], 'cancelled.png', { type: 'image/png' })
            : file;
        dialog = await selectChapterFile(selected);
        if (timing === 'after cancellation and reselection') {
          fireEvent.click(
            within(dialog).getByRole('button', { name: 'Close' })
          );
          dialog = await selectChapterFile(file);
        }
      }
      await act(async () => {
        if (timing === 'before a failed response') {
          firstSave.reject('Draft save failed');
        } else {
          firstSave.resolve(buildSavedStoryMap('Draft with upload'));
        }
      });
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Add media' })
      );
      await act(async () => jest.advanceTimersByTime(1500));
      await waitFor(() => expect(terrasoApi.request).toHaveBeenCalledTimes(2));

      const uploadBody = terrasoApi.request.mock.calls[1][0].body;
      const uploadConfig = JSON.parse(uploadBody.get('configuration'));
      expect(uploadConfig.title).toBe(
        timing === 'before a stale response'
          ? 'Newer draft'
          : 'Draft with upload'
      );
      const media = uploadConfig.chapters[1].mediaItems[0];
      expect(media).toEqual(
        expect.objectContaining({
          filename: file.name,
          type: file.type,
          contentId: expect.any(String),
        })
      );
      const uploadedFiles = uploadBody.getAll('files');
      expect(uploadedFiles).toHaveLength(1);
      expect(uploadedFiles[0]).toBeInstanceOf(File);
      expect(uploadedFiles[0].name).toBe(media.contentId);
      expect(uploadedFiles[0].type).toBe(file.type);
      expect(await readFileText(uploadedFiles[0])).toBe('selected image bytes');

      const savedMedia = {
        ...media,
        signedUrl: 'https://test.com/saved-selected.png',
      };
      delete savedMedia.contentId;
      const savedConfig = {
        ...uploadConfig,
        chapters: uploadConfig.chapters.map((chapter, index) =>
          index === 1 ? { ...chapter, mediaItems: [savedMedia] } : chapter
        ),
      };
      await act(async () => {
        uploadSave.resolve({
          ...buildSavedStoryMap('Draft with upload'),
          configuration: savedConfig,
        });
      });
      expect(
        within(
          screen.getByRole('region', { name: 'Chapter: Chapter 2' })
        ).getByRole('img', { name: 'image media' })
      ).toHaveAttribute('src', savedMedia.signedUrl);

      terrasoApi.request.mockResolvedValueOnce({
        ...buildSavedStoryMap('Another edit'),
        configuration: { ...savedConfig, title: 'Another edit' },
      });
      const updatedTitleSection = screen.getByRole('region', {
        name: `Title for: ${savedConfig.title}`,
      });
      fireEvent.click(
        within(updatedTitleSection).getByRole('heading', {
          name: savedConfig.title,
        })
      );
      fireEvent.change(
        within(updatedTitleSection).getByRole('textbox', {
          name: 'Story map title (Required)',
        }),
        { target: { value: 'Another edit' } }
      );
      await act(async () => jest.advanceTimersByTime(1500));
      expect(terrasoApi.request).toHaveBeenCalledTimes(3);
      const nextBody = terrasoApi.request.mock.calls[2][0].body;
      expect(nextBody.getAll('files')).toHaveLength(0);
      expect(
        JSON.parse(nextBody.get('configuration')).chapters[1].mediaItems[0]
      ).toEqual(savedMedia);

      view.unmount();
      terrasoApi.requestGraphQL.mockResolvedValue({
        storyMaps: {
          edges: [
            {
              node: {
                ...API_STORY_MAP,
                configuration: JSON.stringify(savedConfig),
              },
            },
          ],
        },
      });
      await setup({ id: API_STORY_MAP.createdBy.id });
      expect(
        within(
          screen.getByRole('region', { name: 'Chapter: Chapter 2' })
        ).getByRole('img', { name: 'image media' })
      ).toHaveAttribute('src', savedMedia.signedUrl);
    } finally {
      mockShowChapterEditor = false;
      jest.useRealTimers();
    }
  }
);

test('StoryMapUpdate: publish responses still complete after local edits while publish is in flight', async () => {
  const trackEvent = jest.fn();
  const publishRequest = createDeferred();

  useAnalytics.mockReturnValue({
    trackEvent,
  });
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: {
      edges: [
        {
          node: API_STORY_MAP,
        },
      ],
    },
  });
  terrasoApi.request.mockImplementationOnce(() => publishRequest.promise);

  await setup({ id: API_STORY_MAP.createdBy.id });

  const titleSection = screen.getByRole('region', {
    name: 'Title for: Story Map Title',
  });

  await act(async () => {
    fireEvent.click(
      within(titleSection).getByRole('heading', { name: 'Story Map Title' })
    );
  });

  const titleInput = within(titleSection).getByRole('textbox', {
    name: 'Story map title (Required)',
  });

  await act(async () => {
    fireEvent.change(titleInput, {
      target: { value: 'First published title' },
    });
  });

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
  });

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  await act(async () => {
    fireEvent.change(titleInput, {
      target: { value: 'Edited after publish click' },
    });
  });

  expect(terrasoApi.request).toHaveBeenCalledTimes(1);

  await act(async () => {
    publishRequest.resolve(buildSavedStoryMap('First published title', true));
  });

  await waitFor(() => {
    expect(trackEvent).toHaveBeenCalledWith('storymap.publish', {
      props: {
        'ILM Output': 'Landscape Narratives',
        map: '2b8b8352-2d41-4c92-9b97-0d5eb019d5ee',
      },
    });
  });
});

test('StoryMapUpdate: Show Share Dialog', async () => {
  terrasoApi.requestGraphQL.mockResolvedValue({
    storyMaps: {
      edges: [{ node: API_STORY_MAP }],
    },
  });
  await setup({ id: API_STORY_MAP.createdBy.id });

  const rightSidebar = screen.getByRole('complementary', {
    name: 'Right sidebar',
  });
  const shareButton = within(rightSidebar).getByRole('button', {
    name: 'Invite editor',
  });
  await act(async () => fireEvent.click(shareButton));

  expect(
    screen.getByRole('dialog', { name: 'Invite Editors' })
  ).toBeInTheDocument();

  // Show members list
  const membersList = screen.getByRole('list', { name: 'People with access' });
  expect(membersList).toBeInTheDocument();
  expect(within(membersList).getAllByRole('listitem')).toHaveLength(3);
  API_STORY_MAP.membershipList.memberships.edges.forEach(({ node }) => {
    expect(
      within(membersList).getByRole('listitem', {
        name:
          node.pendingEmail || i18n.t('user.full_name', { user: node.user }),
      })
    ).toBeInTheDocument();
  });

  // Show owner
  expect(
    within(membersList).getByRole('listitem', { name: 'Pedro Paez' })
  ).toBeInTheDocument();

  // Show cancel button
  const cancelButton = screen.getByRole('button', { name: 'Cancel' });
  expect(cancelButton).toBeInTheDocument();
});

test('StoryMapUpdate: Share Dialog invite members', async () => {
  const trackEvent = jest.fn();
  useAnalytics.mockReturnValue({
    trackEvent,
  });
  mockTerrasoAPIrequestGraphQL({
    'query fetchStoryMap': Promise.resolve({
      storyMaps: {
        edges: [{ node: API_STORY_MAP }],
      },
    }),
    'mutation addMemberships': Promise.resolve({
      saveStoryMapMembership: {
        memberships: [
          {
            id: 'new-id-1',
            userRole: MEMBERSHIP_ROLE_EDITOR,
            membershipStatus: 'PENDING',
            pendingEmail: 'email2@test.com',
          },
          {
            id: 'new-id-2',
            userRole: MEMBERSHIP_ROLE_EDITOR,
            membershipStatus: 'PENDING',
            user: {
              firstName: 'Manuel',
              lastName: 'Perez',
              email: 'manuel.perez@test.com',
            },
          },
        ],
      },
    }),
  });

  await setup({ id: API_STORY_MAP.createdBy.id });
  expect(terrasoApi.requestGraphQL).toHaveBeenCalledTimes(1);
  const rightSidebar = screen.getByRole('complementary', {
    name: 'Right sidebar',
  });
  const shareButton = within(rightSidebar).getByRole('button', {
    name: 'Invite editor',
  });
  await act(async () => fireEvent.click(shareButton));

  const inviteButton = within(
    screen.getByRole('dialog', { name: 'Invite Editors' })
  ).getByRole('button', { name: 'Invite' });
  expect(inviteButton).toBeInTheDocument();

  changeCombobox(screen, 'Editors', 'email1@text.com email2@test.com');

  await act(async () => fireEvent.click(inviteButton));

  expect(terrasoApi.requestGraphQL).toHaveBeenCalledTimes(2);

  const inviteCall = terrasoApi.requestGraphQL.mock.calls[1][1];

  expect(inviteCall).toMatchObject({
    input: {
      userEmails: ['email1@text.com', 'email2@test.com'],
      userRole: MEMBERSHIP_ROLE_EDITOR,
      storyMapId: API_STORY_MAP.storyMapId,
      storyMapSlug: API_STORY_MAP.slug,
    },
  });

  const membersList = screen.getByRole('list', { name: 'People with access' });
  expect(membersList).toBeInTheDocument();
  expect(within(membersList).getAllByRole('listitem')).toHaveLength(5);
  expect(
    within(membersList).getByRole('listitem', { name: 'email2@test.com' })
  ).toBeInTheDocument();
  expect(
    within(membersList).getByRole('listitem', { name: 'Manuel Perez' })
  ).toBeInTheDocument();

  expect(trackEvent).toHaveBeenCalledWith('storymap.share.invite', {
    props: {
      count: 2,
      map: '2b8b8352-2d41-4c92-9b97-0d5eb019d5ee',
    },
  });
});

test('StoryMapUpdate: Share Dialog remove members', async () => {
  const trackEvent = jest.fn();
  useAnalytics.mockReturnValue({
    trackEvent,
  });
  mockTerrasoAPIrequestGraphQL({
    'query fetchStoryMap': Promise.resolve({
      storyMaps: {
        edges: [{ node: API_STORY_MAP }],
      },
    }),
    'mutation deleteMembership': Promise.resolve(
      _.set('deleteStoryMapMembership.membership', {}, {})
    ),
  });

  await setup({ id: API_STORY_MAP.createdBy.id });
  expect(terrasoApi.requestGraphQL).toHaveBeenCalledTimes(1);
  const rightSidebar = screen.getByRole('complementary', {
    name: 'Right sidebar',
  });
  const shareButton = within(rightSidebar).getByRole('button', {
    name: 'Invite editor',
  });
  await act(async () => fireEvent.click(shareButton));

  const removeButton = within(
    screen.getByRole('listitem', { name: 'Jose Perez' })
  ).getByRole('button', { name: 'Remove' });
  expect(removeButton).toBeInTheDocument();

  await act(async () => fireEvent.click(removeButton));

  const confirmationButton = screen.getByRole('button', {
    name: 'Remove',
  });

  await act(async () => fireEvent.click(confirmationButton));

  expect(terrasoApi.requestGraphQL).toHaveBeenCalledTimes(2);

  const removeCall = terrasoApi.requestGraphQL.mock.calls[1][1];

  expect(removeCall).toMatchObject({
    input: {
      id: '75bdc04e-9bdc-4c46-b8cb-916a93e8f4b8',
      storyMapId: 'c4411282',
      storyMapSlug: 'test-slug',
    },
  });

  expect(trackEvent).toHaveBeenCalledWith('storymap.share.remove', {
    props: { map: '2b8b8352-2d41-4c92-9b97-0d5eb019d5ee' },
  });
});

test('StoryMapUpdate: See story map as editor', async () => {
  mockTerrasoAPIrequestGraphQL({
    'query fetchStoryMap': Promise.resolve({
      storyMaps: {
        edges: [
          {
            node: {
              ...API_STORY_MAP,
              membershipList: {
                ...API_STORY_MAP.membershipList,
                accountMembership: {
                  id: API_STORY_MAP.membershipList.memberships.edges[1].node.id,
                  userRole: MEMBERSHIP_ROLE_EDITOR,
                  membershipStatus: 'APPROVED',
                },
              },
            },
          },
        ],
      },
    }),
  });

  await setup(API_STORY_MAP.membershipList.memberships.edges[1].node.user);

  expect(terrasoApi.requestGraphQL).toHaveBeenCalledTimes(1);

  expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
  const rightSidebar = screen.getByRole('complementary', {
    name: 'Right sidebar',
  });
  const shareButton = within(rightSidebar).getByRole('button', {
    name: 'Invite editor',
  });
  await act(async () => fireEvent.click(shareButton));

  const membersList = screen.getByRole('list', { name: 'People with access' });
  API_STORY_MAP.membershipList.memberships.edges.forEach(({ node }) => {
    expect(
      within(membersList).getByRole('listitem', {
        name:
          node.pendingEmail || i18n.t('user.full_name', { user: node.user }),
      })
    ).toBeInTheDocument();
  });

  expect(screen.queryAllByRole('button', { name: 'Remove' }).length).toBe(1);
});
