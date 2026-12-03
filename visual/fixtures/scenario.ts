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
import { ApiFixtures } from './api';
import { AppState, createStore } from 'terraso-web-client/terrasoApi/store';

/**
 * One named state of a story: props, API fixtures and a preloaded store.
 * Stories export a record of these and mount the scenario selected by props.
 */
export type Scenario<P = undefined> = {
  props?: P;
  api?: ApiFixtures;
  store?: Partial<AppState>;
};

/**
 * Identity helper that preserves the keys of a scenario record, so
 * `SCENARIOS satisfies Record<string, Scenario<Props>>` keeps working:
 *
 *   export const SCENARIOS = defineScenarios({
 *     default: { api: { ... } },
 *     empty: { api: { ... } },
 *   });
 */
export const defineScenarios = <
  P = undefined,
  S extends Record<string, Scenario<P>> = Record<string, Scenario<P>>,
>(
  scenarios: S
) => scenarios;

/**
 * Creates exactly one redux store per mounted story, preloaded with
 * `initialState`. The store is intentionally not rebuilt when the scenario
 * changes: call `mount()` again (or pass different props before the first
 * render) instead of relying on `update()` to re-run this initializer.
 */
export const useStoryStore = (initialState?: Partial<AppState>) => {
  const [store] = useState(() => createStore(initialState));
  return store;
};
