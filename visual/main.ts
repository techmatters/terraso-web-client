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

// Static entry so `window.mount` exists by the time the `load` event fires;
// Playwright's built-in `mount` fixture evaluates immediately after navigation.
//
// The config import must stay first: `terraso-client-shared` reads its API
// config while its modules are evaluated, and throws otherwise.
// prettier-ignore
import 'terraso-web-client/config';
// prettier-ignore
import './gallery';
