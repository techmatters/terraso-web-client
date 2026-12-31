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
import { Transforms } from 'slate';
import { useSlateStatic } from 'slate-react';

import RichTextEditor from 'terraso-web-client/common/components/RichTextEditor';
import EditableRichText from 'terraso-web-client/storyMap/components/StoryMapForm/EditableRichText';
import {
  InlineMediaCollection,
  InlineMediaToolbar,
} from 'terraso-web-client/storyMap/components/StoryMapForm/InlineMediaCollection';
import { MAX_CHAPTER_MEDIA_ITEMS } from 'terraso-web-client/storyMap/storyMapMediaUtils';

let mockMediaProps;
jest.mock(
  'terraso-web-client/storyMap/components/StoryMapForm/EditableMedia',
  () => props => {
    mockMediaProps = props;
    return (
      <div>
        {props.collectionAction(false)}
        <span>{`items: ${props.value.map(item => item.id).join(',')}`}</span>
        <span>{`presentation: ${props.presentation}`}</span>
        <button onClick={() => props.onChange([...props.value, { id: 'new' }])}>
          Add item
        </button>
        <button onClick={() => props.onPresentationChange('gallery')}>
          Gallery
        </button>
      </div>
    );
  }
);

const isCollection = element => element.type === 'media-collection';
const CaptureEditor = ({ onEditor, guard = true }) => {
  onEditor(useSlateStatic());
  return guard ? <InlineMediaToolbar /> : null;
};
const Harness = ({
  onChange,
  onCollectionChange,
  value,
  onEditor = () => {},
  guard = true,
}) => (
  <RichTextEditor
    value={value || [{ type: 'paragraph', children: [{ text: 'Text' }] }]}
    onChange={onChange}
    isCustomVoidElement={isCollection}
    customToolbar={<CaptureEditor onEditor={onEditor} guard={guard} />}
    renderCustomElement={props =>
      isCollection(props.element) ? (
        <InlineMediaCollection
          {...props}
          chapter={{ mediaItems: [] }}
          onCollectionChange={onCollectionChange}
        />
      ) : null
    }
  />
);
const paragraph = (text = '', marks = {}) => ({
  type: 'paragraph',
  children: [{ text, ...marks }],
});
const collection = {
  type: 'media-collection',
  collectionId: 'existing',
  presentation: 'carousel',
  children: [{ text: '' }],
};
const point = (block, offset) => ({ path: [block, 0], offset });
const insertedCollection = expect.objectContaining({
  type: 'media-collection',
  presentation: 'carousel',
});
const insertAt = async (value, selection) => {
  let editor;
  await render(
    <Harness value={value} onChange={() => {}} onEditor={e => (editor = e)} />
  );
  if (selection) {
    act(() => Transforms.select(editor, selection));
  }
  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    )
  );
  return editor.children;
};

test('replaces only the selected empty paragraph, preserving other blank paragraphs', async () => {
  const result = await insertAt(
    [paragraph(), paragraph(), paragraph('after'), paragraph()],
    point(1, 0)
  );
  expect(result).toEqual([
    paragraph(),
    insertedCollection,
    paragraph('after'),
    paragraph(),
  ]);
});

test('without a selection replaces the final empty paragraph and leaves a following paragraph', async () => {
  const result = await insertAt([paragraph('before'), paragraph()]);
  expect(result).toEqual([
    paragraph('before'),
    insertedCollection,
    paragraph(),
  ]);
});

test('inserting beside a collection leaves an editable paragraph between collections', async () => {
  const result = await insertAt([paragraph(), collection], point(0, 0));
  expect(result).toEqual([
    paragraph(),
    insertedCollection,
    paragraph(),
    collection,
  ]);
});

test('two sequential insertions preserve a paragraph for typing between collections', async () => {
  let editor;
  await render(
    <Harness
      value={[paragraph()]}
      onChange={() => {}}
      onEditor={e => (editor = e)}
    />
  );
  const insert = () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    );
  await act(async () => insert());
  await act(async () => insert());
  expect(editor.children).toEqual([
    paragraph(),
    insertedCollection,
    paragraph(),
    insertedCollection,
    paragraph(),
  ]);
  expect(editor.selection).toEqual({
    anchor: point(2, 0),
    focus: point(2, 0),
  });
  await act(async () => Transforms.insertText(editor, 'between'));
  expect(editor.children[2]).toEqual(paragraph('between'));
  expect(editor.selection.anchor).toEqual({ ...point(2, 0), offset: 7 });
});

test('inserting at the beginning leaves an editable paragraph before the collection', async () => {
  let editor;
  await render(
    <Harness
      value={[paragraph()]}
      onChange={() => {}}
      onEditor={e => (editor = e)}
    />
  );

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    );
  });
  expect(editor.children).toEqual([
    paragraph(),
    insertedCollection,
    paragraph(),
  ]);

  await act(async () => {
    Transforms.select(editor, point(0, 0));
    Transforms.insertText(editor, 'before');
  });
  expect(editor.children).toEqual([
    paragraph('before'),
    insertedCollection,
    paragraph(),
  ]);
});

test('inserting while a collection is selected leaves a paragraph between collections', async () => {
  let editor;
  await render(
    <Harness
      value={[collection]}
      onChange={() => {}}
      onEditor={e => (editor = e)}
    />
  );
  await act(async () => Transforms.select(editor, [0]));
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    );
  });

  expect(editor.children).toEqual([
    collection,
    paragraph(),
    insertedCollection,
    paragraph(),
  ]);
});

test('does not allow inserting a collection inside a list', async () => {
  let editor;
  const list = {
    type: 'bulleted-list',
    children: [
      {
        type: 'list-item',
        children: [{ text: 'Item' }],
      },
    ],
  };
  await render(
    <Harness value={[list]} onChange={() => {}} onEditor={e => (editor = e)} />
  );
  await act(async () =>
    Transforms.select(editor, { path: [0, 0, 0], offset: 1 })
  );
  const insert = screen.getByRole('button', {
    name: 'Insert media collection',
  });
  expect(insert).toBeDisabled();

  await act(async () => fireEvent.click(insert));
  expect(editor.children).toEqual([list]);
});

test('inserting in a nonempty paragraph splits its text', async () => {
  const result = await insertAt([paragraph('beforeafter')], point(0, 6));
  expect(result).toEqual([
    paragraph('before'),
    insertedCollection,
    paragraph('after'),
  ]);
});

test('replacing a formatted empty paragraph does not transfer formatting', async () => {
  const result = await insertAt([paragraph('', { bold: true })], point(0, 0));
  expect(result).toEqual([paragraph(), insertedCollection, paragraph()]);
  expect(result[1].children).toEqual([{ text: '' }]);
});

const setup = async () => {
  let editor;
  const view = await render(
    <Harness
      value={[paragraph('before'), collection, paragraph('after')]}
      onChange={() => {}}
      onEditor={e => (editor = e)}
    />
  );
  return { editor, ...view };
};
const dialog = () => screen.getByRole('dialog');

test.each([
  ['backward', point(2, 0), 'deleteBackward'],
  ['forward', point(0, 6), 'deleteForward'],
  ['selected collection backward', point(1, 0), 'deleteBackward'],
  ['selected collection forward', point(1, 0), 'deleteForward'],
  [
    'selected collection block backward',
    point(1, 0),
    'deleteBackward',
    'block',
  ],
  ['selected collection block forward', point(1, 0), 'deleteForward', 'block'],
])(
  '%s deletion confirms, cancels and ignores repeats',
  async (_label, at, method, unit = 'character') => {
    const { editor } = await setup();
    await act(async () => Transforms.select(editor, at));
    const before = JSON.stringify(editor.children);
    await act(async () => {
      editor[method](unit);
      editor[method](unit);
    });
    expect(JSON.stringify(editor.children)).toBe(before);
    expect(dialog()).toBeInTheDocument();
    await act(async () =>
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    );
    expect(JSON.stringify(editor.children)).toBe(before);
    await act(async () => editor[method](unit));
    await act(async () =>
      fireEvent.click(
        within(dialog()).getByRole('button', { name: 'Delete collection' })
      )
    );
    expect(editor.children.some(isCollection)).toBe(false);
    await act(async () => editor.undo());
    expect(editor.children).toEqual([
      paragraph('before'),
      collection,
      paragraph('after'),
    ]);
  }
);

test('a follow-up deletion while confirmation is pending cannot partially change text', async () => {
  const { editor } = await setup();
  await act(async () => Transforms.select(editor, point(2, 0)));
  const before = JSON.stringify(editor.children);
  await act(async () => {
    editor.deleteBackward('character');
    editor.deleteForward('line');
  });
  await act(async () =>
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
  );
  expect(JSON.stringify(editor.children)).toBe(before);
});

test('compound line deletion adjacent to a collection confirms once without partial edits', async () => {
  const { editor } = await setup();
  const before = JSON.stringify(editor.children);
  await act(async () => {
    Transforms.select(editor, point(2, 0));
    editor.deleteBackward('line');
    editor.deleteForward('line');
  });
  expect(JSON.stringify(editor.children)).toBe(before);
  expect(dialog()).toBeInTheDocument();
  await act(async () =>
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
  );
  expect(JSON.stringify(editor.children)).toBe(before);
});

test.each([
  ['word backward', point(2, 0), 'deleteBackward', 'word'],
  ['word forward', point(0, 6), 'deleteForward', 'word'],
  ['line backward', point(2, 0), 'deleteBackward', 'line'],
  ['line forward', point(0, 6), 'deleteForward', 'line'],
  ['block backward', point(2, 0), 'deleteBackward', 'block'],
  ['block forward', point(0, 6), 'deleteForward', 'block'],
])(
  '%s deletion adjacent to a collection is guarded',
  async (_label, at, method, unit) => {
    const { editor } = await setup();
    const before = JSON.stringify(editor.children);
    await act(async () => {
      Transforms.select(editor, at);
      editor[method](unit);
    });
    expect(JSON.stringify(editor.children)).toBe(before);
    expect(dialog()).toBeInTheDocument();
    await act(async () =>
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    );
    expect(JSON.stringify(editor.children)).toBe(before);
  }
);

test.each(['selection', 'document'])(
  'confirmation fails closed when %s changes',
  async change => {
    const { editor } = await setup();
    await act(async () => Transforms.select(editor, point(2, 0)));
    await act(async () => editor.deleteBackward('character'));
    await act(async () => {
      if (change === 'selection') {
        Transforms.select(editor, point(0, 0));
      } else {
        Transforms.insertText(editor, '!', { at: point(0, 0) });
      }
    });
    const before = JSON.stringify(editor.children);
    await act(async () =>
      fireEvent.click(
        within(dialog()).getByRole('button', { name: 'Delete collection' })
      )
    );
    expect(JSON.stringify(editor.children)).toBe(before);
    expect(await screen.findByRole('status')).toHaveTextContent('not deleted');
  }
);

test('ordinary text and collection-free expanded deletion do not prompt', async () => {
  const { editor } = await setup();
  await act(async () => Transforms.select(editor, point(0, 2)));
  await act(async () => editor.deleteBackward('character'));
  expect(editor.children[0]).toEqual(paragraph('bfore'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await act(async () =>
    Transforms.select(editor, { anchor: point(0, 1), focus: point(0, 4) })
  );
  await act(async () => editor.deleteFragment());
  expect(editor.children.some(isCollection)).toBe(true);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test.each([
  ['expanded deletion', editor => editor.deleteFragment()],
  ['typing over selection', editor => editor.insertText('replacement')],
  [
    'pasting over selection',
    editor =>
      editor.insertData({
        getData: type => (type === 'text/plain' ? 'pasted' : ''),
      }),
  ],
])(
  '%s containing a collection confirms before changing content',
  async (_label, operation) => {
    const { editor } = await setup();
    const before = JSON.stringify(editor.children);
    const selectRange = () =>
      Transforms.select(editor, {
        anchor: point(0, 1),
        focus: point(2, 2),
      });
    await act(async () => {
      selectRange();
      operation(editor);
    });
    expect(JSON.stringify(editor.children)).toBe(before);
    expect(dialog()).toBeInTheDocument();
    await act(async () =>
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    );
    expect(JSON.stringify(editor.children)).toBe(before);

    await act(async () => {
      selectRange();
      operation(editor);
    });
    await act(async () =>
      fireEvent.click(
        within(dialog()).getByRole('button', { name: 'Delete collection' })
      )
    );
    expect(editor.children.some(isCollection)).toBe(false);
  }
);

test('unmounting with an open confirmation discards the pending command', async () => {
  const { editor, unmount } = await setup();
  await act(async () => Transforms.select(editor, point(2, 0)));
  await act(async () => editor.deleteBackward('character'));
  unmount();
  expect(editor.children.some(isCollection)).toBe(true);
});

test('inserted collection can be updated and deleted; late media updates are ignored', async () => {
  const onChange = jest.fn();
  const onCollectionChange = jest.fn();
  await render(
    <Harness onChange={onChange} onCollectionChange={onCollectionChange} />
  );
  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    )
  );
  const inserted = onChange.mock.lastCall[0].find(isCollection);
  expect(inserted).toMatchObject({ presentation: 'carousel' });
  expect(mockMediaProps.maxItems).toBe(MAX_CHAPTER_MEDIA_ITEMS);
  expect(mockMediaProps.limitMessage).toBe(
    'Maximum of 6 media items per gallery.'
  );
  const lateUpdate = mockMediaProps.onChange;
  const items = [{ id: 'media' }];
  act(() => lateUpdate(items));
  expect(onCollectionChange).toHaveBeenCalledWith(inserted.collectionId, items);
  await act(async () => mockMediaProps.onPresentationChange('gallery'));
  expect(onChange.mock.lastCall[0].find(isCollection).presentation).toBe(
    'gallery'
  );
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Delete collection' }))
  );
  expect(dialog()).toBeInTheDocument();
  expect(onChange.mock.lastCall[0].find(isCollection)).toBeDefined();
  await act(async () =>
    fireEvent.click(
      within(dialog()).getByRole('button', { name: 'Delete collection' })
    )
  );
  expect(onChange.mock.lastCall[0].find(isCollection)).toBeUndefined();
  act(() => lateUpdate(items));
  expect(onCollectionChange).toHaveBeenCalledTimes(1);
});

const helloParagraph = { type: 'paragraph', children: [{ text: 'Hello' }] };

test('inserts an empty collection through the toolbar click', async () => {
  const onChange = jest.fn();
  await render(
    <EditableRichText
      chapter={{ mediaItems: [] }}
      onCollectionChange={jest.fn()}
      value={[helloParagraph]}
      onChange={onChange}
    />
  );

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    );
  });

  const collection = onChange.mock.lastCall[0].find(
    node => node.type === 'media-collection'
  );
  expect(collection).toEqual({
    type: 'media-collection',
    collectionId: expect.any(String),
    presentation: 'carousel',
    children: [{ text: '' }],
  });
  expect(onChange.mock.lastCall[0].at(-1)).toEqual({
    type: 'paragraph',
    children: [{ text: '' }],
  });
  expect(screen.getByText('items:')).toBeInTheDocument();
});

test('provides an editable paragraph after a previously saved final collection', async () => {
  await render(
    <EditableRichText
      label="Chapter text"
      chapter={{ mediaItems: [] }}
      onCollectionChange={jest.fn()}
      value={[
        {
          type: 'media-collection',
          collectionId: 'group',
          presentation: 'carousel',
          children: [{ text: '' }],
        },
      ]}
      onChange={jest.fn()}
    />
  );

  const editor = screen.getByRole('textbox', { name: 'Chapter text' });
  expect(editor.lastElementChild.tagName).toBe('P');
  expect(editor.lastElementChild).toHaveTextContent('');
});

test('provides an editable paragraph before a previously saved leading collection', async () => {
  await render(
    <EditableRichText
      label="Chapter text"
      chapter={{ mediaItems: [] }}
      onCollectionChange={jest.fn()}
      value={[
        {
          type: 'media-collection',
          collectionId: 'group',
          presentation: 'carousel',
          children: [{ text: '' }],
        },
        helloParagraph,
      ]}
      onChange={jest.fn()}
    />
  );

  const editor = screen.getByRole('textbox', { name: 'Chapter text' });
  expect(editor.firstElementChild.tagName).toBe('P');
  expect(editor.firstElementChild).toHaveTextContent('');
});

test('edits only the selected collection and saves its presentation in Slate', async () => {
  const onChange = jest.fn();
  const onCollectionChange = jest.fn();
  await render(
    <EditableRichText
      chapter={{
        mediaItems: [
          { id: 'first', inlineCollectionId: 'group' },
          { id: 'other', inlineCollectionId: 'other-group' },
        ],
      }}
      onCollectionChange={onCollectionChange}
      value={[
        helloParagraph,
        {
          type: 'media-collection',
          collectionId: 'group',
          presentation: 'carousel',
          children: [{ text: '' }],
        },
      ]}
      onChange={onChange}
    />
  );

  expect(screen.getByText('items: first')).toBeInTheDocument();
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
  );
  expect(onCollectionChange).toHaveBeenCalledWith('group', [
    { id: 'first', inlineCollectionId: 'group' },
    { id: 'new' },
  ]);
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Gallery' }))
  );
  expect(onChange.mock.lastCall[0][1].presentation).toBe('gallery');
});
