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

import RichTextEditor from 'terraso-web-client/common/components/RichTextEditor';
import {
  InlineMediaCollection,
  InlineMediaToolbar,
} from 'terraso-web-client/storyMap/components/StoryMapForm/InlineMediaCollection';

let mockMediaProps;
jest.mock(
  'terraso-web-client/storyMap/components/StoryMapForm/EditableMedia',
  () => props => {
    mockMediaProps = props;
    return <div>{props.collectionAction(false)}</div>;
  }
);

const isCollection = element => element.type === 'media-collection';

const Harness = ({ onChange, onCollectionChange }) => (
  <RichTextEditor
    value={[{ type: 'paragraph', children: [{ text: 'Text' }] }]}
    onChange={onChange}
    isCustomVoidElement={isCollection}
    customToolbar={<InlineMediaToolbar />}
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
  expect(mockMediaProps.maxItems).toBe(5);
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
