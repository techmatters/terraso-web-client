/*
 * Copyright © 2026 Technology Matters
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
  within,
} from 'terraso-web-client/tests/utils';
import { Editor, Transforms } from 'slate';
import { HistoryEditor } from 'slate-history';
import * as api from 'terraso-client-shared/terrasoApi/api';

import BufferedChapterForm from 'terraso-web-client/storyMap/components/StoryMapForm/BufferedChapterForm';
import {
  StoryMapConfigContextProvider,
  useStoryMapBufferedChapterActionsContext,
  useStoryMapConfigDataContext,
  useStoryMapMediaContext,
} from 'terraso-web-client/storyMap/components/StoryMapForm/storyMapConfigContext';
import { GALLERY_ITEM_DRAG_TYPE } from 'terraso-web-client/storyMap/storyMapMediaUtils';
import { updateStoryMap } from 'terraso-web-client/storyMap/storyMapService';

jest.mock('terraso-client-shared/terrasoApi/api');

// Capture the real editor and the collection's callback without replacing its UI.
let mockEditor;
let mockInlineMediaChange;
jest.mock(
  'terraso-web-client/storyMap/components/StoryMapForm/EditableMedia',
  () => {
    const Actual = jest.requireActual(
      'terraso-web-client/storyMap/components/StoryMapForm/EditableMedia'
    ).default;
    return props => {
      if (props.collectionAction) {
        mockInlineMediaChange = props.onChange;
      }
      return <Actual {...props} />;
    };
  }
);
jest.mock(
  'terraso-web-client/storyMap/components/StoryMapForm/InlineMediaCollection',
  () => {
    const actual = jest.requireActual(
      'terraso-web-client/storyMap/components/StoryMapForm/InlineMediaCollection'
    );
    const { useSlate } = jest.requireActual('slate-react');
    return {
      ...actual,
      InlineMediaToolbar: () => {
        mockEditor = useSlate();
        return <actual.InlineMediaToolbar />;
      },
    };
  }
);

const block = collectionId => ({
  type: 'media-collection',
  collectionId,
  presentation: 'carousel',
  children: [{ text: '' }],
});
const header = {
  id: 'header',
  type: 'image/png',
  signedUrl: 'https://example.com/header.png',
  altText: 'Header image',
};
const first = {
  id: 'first',
  type: 'image/png',
  signedUrl: 'https://example.com/first.png',
  altText: 'First image',
  inlineCollectionId: 'first-collection',
};
const second = {
  id: 'second',
  type: 'image/png',
  signedUrl: 'https://example.com/second.png',
  altText: 'Second image',
  inlineCollectionId: 'second-collection',
};
const chapter = {
  id: 'chapter-1',
  title: 'Chapter 1',
  description: [
    { type: 'paragraph', children: [{ text: 'Before' }] },
    block('first-collection'),
    { type: 'paragraph', children: [{ text: 'Between' }] },
    block('second-collection'),
    { type: 'paragraph', children: [{ text: 'After' }] },
  ],
  mediaItems: [header, first, second],
};
let currentConfig;
let currentFiles;
const ChapterHarness = () => {
  const { config } = useStoryMapConfigDataContext();
  const { mediaFiles } = useStoryMapMediaContext();
  const { flushBufferedChapterEdits } =
    useStoryMapBufferedChapterActionsContext();
  currentConfig = config;
  currentFiles = mediaFiles;
  return (
    <>
      <BufferedChapterForm record={config.chapters[0]} />
      <button onClick={() => flushBufferedChapterEdits()}>Flush edits</button>
    </>
  );
};

const setup = async (chapterConfig = chapter) => {
  api.request.mockReset();
  await render(
    <StoryMapConfigContextProvider
      baseConfig={{ chapters: [chapterConfig], dataLayers: {} }}
      storyMap={{ id: 'story-1', memberships: [] }}
    >
      <ChapterHarness />
    </StoryMapConfigContextProvider>
  );
};

const collectionIds = description =>
  description
    .filter(node => node.type === 'media-collection')
    .map(node => node.collectionId);

test('deleting populated media preserves the other collection through draft, publish, undo and stale updates', async () => {
  await setup();
  expect(screen.getByRole('img', { name: 'First image' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Second image' })).toBeInTheDocument();
  // The last rendered inline callback belongs to the second collection.
  const staleUpdate = mockInlineMediaChange;
  await act(async () =>
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Delete collection' })[1]
    )
  );
  await act(async () =>
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete collection',
      })
    )
  );
  await act(async () => fireEvent.click(screen.getByText('Flush edits')));
  expect(collectionIds(currentConfig.chapters[0].description)).toEqual([
    'first-collection',
  ]);
  expect(currentConfig.chapters[0].mediaItems).toEqual([header, first]);
  expect(
    screen.queryByRole('img', { name: 'Second image' })
  ).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'First image' })).toBeInTheDocument();

  api.request.mockResolvedValue({});
  for (const publish of [false, true]) {
    await updateStoryMap({
      storyMap: { id: 'story-1', config: currentConfig, publish },
      files: currentFiles,
    });
    const body = api.request.mock.calls.at(-1)[0].body;
    const saved = JSON.parse(body.get('configuration')).chapters[0];
    expect(body.get('publish')).toBe(String(publish));
    expect(collectionIds(saved.description)).toEqual(['first-collection']);
    expect(saved.mediaItems.map(item => item.id)).toEqual(['header', 'first']);
    expect(body.getAll('files')).toEqual([]);
  }

  await act(async () => HistoryEditor.undo(mockEditor));
  await act(async () => staleUpdate([second]));
  await act(async () => fireEvent.click(screen.getByText('Flush edits')));
  expect(collectionIds(currentConfig.chapters[0].description)).toEqual([
    'first-collection',
    'second-collection',
  ]);
  expect(currentConfig.chapters[0].mediaItems).toEqual([header, first]);
  expect(
    screen.queryByRole('img', { name: 'Second image' })
  ).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('previous media');
});

test('undoing deletion of an empty collection does not warn about lost media', async () => {
  await setup({
    ...chapter,
    description: [
      { type: 'paragraph', children: [{ text: 'Before' }] },
      block('empty-collection'),
      { type: 'paragraph', children: [{ text: 'After' }] },
    ],
    mediaItems: [header],
  });
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Delete collection' }))
  );
  await act(async () =>
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete collection',
      })
    )
  );
  await act(async () => fireEvent.click(screen.getByText('Flush edits')));
  expect(collectionIds(currentConfig.chapters[0].description)).toEqual([]);
  await act(async () => HistoryEditor.undo(mockEditor));
  await act(async () => fireEvent.click(screen.getByText('Flush edits')));
  expect(collectionIds(currentConfig.chapters[0].description)).toEqual([
    'empty-collection',
  ]);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

const clipboard = () => {
  const data = {};
  return {
    setData: (type, value) => (data[type] = value),
    getData: type => data[type] || '',
    files: [],
    types: [],
  };
};

test('gallery drag dropped on chapter text is cancelled without changing content', async () => {
  await setup();
  const textbox = screen.getByRole('textbox', { name: 'Chapter description' });
  const before = JSON.stringify(mockEditor.children);
  const dataTransfer = {
    types: [GALLERY_ITEM_DRAG_TYPE],
    getData: jest.fn(() => '0'),
    setData: jest.fn(),
  };
  await act(async () => {
    expect(fireEvent.dragOver(textbox, { dataTransfer })).toBe(false);
    fireEvent.drop(textbox, { dataTransfer });
  });
  expect(JSON.stringify(mockEditor.children)).toBe(before);
  expect(screen.getByRole('status')).toHaveTextContent(
    'within their own gallery'
  );
});

test('editor notices clear on the next edit and after the timeout', async () => {
  jest.useFakeTimers();
  try {
    await setup();
    const textbox = screen.getByRole('textbox', {
      name: 'Chapter description',
    });
    Object.defineProperty(textbox, 'isContentEditable', { value: true });
    const data = clipboard();
    await act(async () => {
      Transforms.select(mockEditor, {
        anchor: Editor.start(mockEditor, [0]),
        focus: Editor.end(mockEditor, [2]),
      });
      fireEvent.copy(textbox, { clipboardData: data });
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Media collections were not copied'
    );
    await act(async () => {
      Transforms.insertText(mockEditor, '!', {
        at: Editor.start(mockEditor, [0]),
      });
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await act(async () => {
      Transforms.select(mockEditor, {
        anchor: Editor.start(mockEditor, [0]),
        focus: Editor.end(mockEditor, [2]),
      });
      fireEvent.copy(textbox, { clipboardData: data });
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('mixed copy, cut and drag never copy collection controls or remove content', async () => {
  await setup();
  const textbox = screen.getByRole('textbox', { name: 'Chapter description' });
  Object.defineProperty(textbox, 'isContentEditable', { value: true });
  const data = clipboard();
  await act(async () => {
    Transforms.select(mockEditor, {
      anchor: Editor.start(mockEditor, [0]),
      focus: Editor.end(mockEditor, [2]),
    });
    fireEvent.copy(textbox, { clipboardData: data });
  });
  expect(data.getData('text/plain')).toContain('Before');
  expect(data.getData('text/plain')).toContain('Between');
  expect(data.getData('text/plain')).not.toContain('Delete collection');
  const copiedFragment = data.getData('application/x-slate-fragment');
  expect(copiedFragment).not.toBe('');
  const copiedContent = JSON.stringify(
    JSON.parse(decodeURIComponent(window.atob(copiedFragment)))
  );
  expect(copiedContent).toContain('Before');
  expect(copiedContent).toContain('Between');
  expect(copiedContent).not.toContain('first-collection');
  expect(copiedContent).not.toContain('Delete collection');
  expect(screen.getByRole('status')).toHaveTextContent(
    'Media collections were not copied'
  );
  await act(async () => fireEvent.cut(textbox, { clipboardData: data }));
  expect(mockEditor.children).toEqual(chapter.description);
  expect(screen.getByRole('status')).toHaveTextContent(
    'selection was not removed'
  );
  await act(async () => {
    expect(fireEvent.dragStart(textbox, { dataTransfer: clipboard() })).toBe(
      false
    );
  });
  expect(mockEditor.children).toEqual(chapter.description);
  expect(screen.getByRole('status')).toHaveTextContent('cannot be dragged');
});
