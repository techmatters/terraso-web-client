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

import { act, render } from 'terraso-web-client/tests/utils';

import useBufferedChapterFields, {
  BUFFERED_FIELD_COMMIT_STRATEGIES,
} from 'terraso-web-client/storyMap/components/StoryMapForm/useBufferedChapterFields';

const mockSetConfig = jest.fn();
const mockSetDirty = jest.fn();
const mockRegister = jest.fn(() => () => {});
jest.mock(
  'terraso-web-client/storyMap/components/StoryMapForm/storyMapConfigContext',
  () => ({
    useStoryMapConfigActionsContext: () => ({ setConfig: mockSetConfig }),
    useStoryMapBufferedChapterActionsContext: () => ({
      setChapterHasBufferedChanges: mockSetDirty,
      registerBufferedChapterUpdateBuilder: mockRegister,
    }),
  })
);

const bufferedFields = {
  description: {
    commitStrategy: BUFFERED_FIELD_COMMIT_STRATEGIES.DEBOUNCED,
    delayMs: 1000,
  },
};
const block = collectionId => ({
  type: 'media-collection',
  collectionId,
  children: [{ text: '' }],
});
const paragraph = text => ({ type: 'paragraph', children: [{ text }] });

beforeEach(() => {
  jest.useFakeTimers();
  mockSetConfig.mockReset();
});
afterEach(() => jest.useRealTimers());

const setup = async chapter => {
  let fields;
  const Harness = () => {
    fields = useBufferedChapterFields({ chapter, bufferedFields });
    return null;
  };
  await render(<Harness />);
  return value => fields.getFieldChangeHandler('description')(value);
};

test('removing a collection persists immediately, deleting only its media', async () => {
  const header = { id: 'header' };
  const removed = { id: 'removed', inlineCollectionId: 'a' };
  const retained = { id: 'retained', inlineCollectionId: 'b' };
  const orphan = { id: 'orphan', inlineCollectionId: 'orphan' };
  const chapter = {
    id: 'chapter',
    description: [paragraph('Before'), block('a'), block('b')],
    mediaItems: [header, removed, retained, orphan],
  };
  const other = { id: 'other', description: 'Unchanged' };
  const setDescription = await setup(chapter);
  const nextDescription = [paragraph('Edited'), block('b')];

  act(() => setDescription([paragraph('Edited'), block('a'), block('b')]));
  expect(mockSetConfig).not.toHaveBeenCalled();
  act(() => setDescription(nextDescription));

  expect(mockSetConfig).toHaveBeenCalledTimes(1);
  const update = mockSetConfig.mock.calls[0][0];
  expect(update({ chapters: [chapter, other] }).chapters).toEqual([
    {
      ...chapter,
      description: nextDescription,
      mediaItems: [header, retained, orphan],
    },
    other,
  ]);
  act(() => jest.advanceTimersByTime(1000));
  expect(mockSetConfig).toHaveBeenCalledTimes(1);
});

test('ordinary text edits remain debounced and preserve existing media', async () => {
  const chapter = {
    id: 'chapter',
    description: [paragraph('Old')],
    mediaItems: [{ id: 'header' }, { id: 'orphan', inlineCollectionId: 'a' }],
  };
  const setDescription = await setup(chapter);
  const description = [paragraph('New')];

  act(() => setDescription(description));
  expect(mockSetConfig).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1000));
  expect(mockSetConfig).toHaveBeenCalledTimes(1);
  expect(
    mockSetConfig.mock.calls[0][0]({ chapters: [chapter] }).chapters
  ).toEqual([{ ...chapter, description }]);
});
