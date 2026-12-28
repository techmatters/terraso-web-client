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

import { act, fireEvent, render, screen } from 'terraso-web-client/tests/utils';
import { Transforms } from 'slate';
import { useSlateStatic } from 'slate-react';

import RichTextEditor from 'terraso-web-client/common/components/RichTextEditor';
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
    return <div>{props.collectionAction(false)}</div>;
  }
);

const isCollection = element => element.type === 'media-collection';

const CaptureEditor = ({ onEditor }) => {
  onEditor(useSlateStatic());
  return <InlineMediaToolbar />;
};

const Harness = ({
  onChange,
  onCollectionChange,
  value,
  onEditor = () => {},
}) => (
  <RichTextEditor
    value={value || [{ type: 'paragraph', children: [{ text: 'Text' }] }]}
    onChange={onChange}
    isCustomVoidElement={isCollection}
    customToolbar={<CaptureEditor onEditor={onEditor} />}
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

const insertAt = async (value, point) => {
  let editor;
  await render(
    <Harness value={value} onChange={() => {}} onEditor={e => (editor = e)} />
  );
  if (point) {
    act(() => Transforms.select(editor, point));
  }
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    );
  });
  return editor.children;
};

const insertedCollection = expect.objectContaining({
  type: 'media-collection',
  presentation: 'carousel',
});

test('replaces only the selected empty paragraph, preserving other blank paragraphs', async () => {
  const result = await insertAt(
    [paragraph(), paragraph(), paragraph('after'), paragraph()],
    { path: [1, 0], offset: 0 }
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
  const result = await insertAt([paragraph(), collection], {
    path: [0, 0],
    offset: 0,
  });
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
    anchor: { path: [2, 0], offset: 0 },
    focus: { path: [2, 0], offset: 0 },
  });
  await act(async () => Transforms.insertText(editor, 'between'));
  expect(editor.children[2]).toEqual(paragraph('between'));
  expect(editor.selection.anchor).toEqual({ path: [2, 0], offset: 7 });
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
    Transforms.select(editor, { path: [0, 0], offset: 0 });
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
  const result = await insertAt([paragraph('beforeafter')], {
    path: [0, 0],
    offset: 6,
  });
  expect(result).toEqual([
    paragraph('before'),
    insertedCollection,
    paragraph('after'),
  ]);
});

test('replacing a formatted empty paragraph does not transfer formatting', async () => {
  const result = await insertAt([paragraph('', { bold: true })], {
    path: [0, 0],
    offset: 0,
  });
  expect(result).toEqual([paragraph(), insertedCollection, paragraph()]);
  expect(result[1].children).toEqual([{ text: '' }]);
});

test('inserted collection can be updated and deleted; late media updates are ignored', async () => {
  const onChange = jest.fn();
  const onCollectionChange = jest.fn();
  await render(
    <Harness onChange={onChange} onCollectionChange={onCollectionChange} />
  );

  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'Insert media collection' })
    );
  });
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

  await act(async () => {
    mockMediaProps.onPresentationChange('gallery');
  });
  expect(onChange.mock.lastCall[0].find(isCollection).presentation).toBe(
    'gallery'
  );

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Delete collection' }));
  });
  expect(onChange.mock.lastCall[0].find(isCollection)).toBeUndefined();
  act(() => lateUpdate(items));
  expect(onCollectionChange).toHaveBeenCalledTimes(1);
});
