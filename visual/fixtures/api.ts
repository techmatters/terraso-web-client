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

// Replaces `terraso-client-shared/terrasoApi/api` in the visual gallery
// (vite.visual.config.ts aliases it here). Phase 0 stories are backend-free,
// so any network call is a bug and fails loudly instead of hitting the guard.

const notAvailable = (name: string): never => {
  throw new Error(
    `[visual] ${name}() is not available in the visual gallery. ` +
      'Add the data your story needs to visual/fixtures/api.ts.'
  );
};

export const requestGraphQL = async (..._args: unknown[]): Promise<never> =>
  notAvailable('requestGraphQL');

export const request = async (..._args: unknown[]): Promise<never> =>
  notAvailable('request');
