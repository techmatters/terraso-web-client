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

// Gallery entry point, loaded from visual/index.html.
//
// `src/config.ts` calls `setAPIConfig()` for terraso-client-shared, and parts of
// the shared package read that config while modules are being evaluated. With a
// static `import './gallery'` the import sorter is free to evaluate app modules
// first (and it does), which throws "Client did not configure Terraso API
// before starting" before `window.mount` is ever defined. Importing the gallery
// dynamically guarantees config is evaluated first.

import 'terraso-web-client/config';

import('./gallery').catch(error => {
  // Fails the waiting `mount` fixture; the reason shows up in the console.
  console.error('[visual] failed to load the gallery', error);
});
