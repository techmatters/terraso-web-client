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

import { useState } from 'react';
import { AppState, createStore } from 'terraso-web-client/terrasoApi/store';

/**
 * Creates exactly one redux store per mounted story, preloaded with
 * `initialState`. The store is intentionally not rebuilt when the story is
 * re-rendered: pass different props before the first render instead.
 */
export const useStoryStore = (initialState?: Partial<AppState>) => {
  const [store] = useState(() => createStore(initialState));
  return store;
};
