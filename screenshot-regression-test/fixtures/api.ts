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

// Replaces `terraso-client-shared/terrasoApi/api` in the screenshot gallery
// (vite.screenshot-regression-test.config.ts aliases it here), so stories never touch the network.
//
// Fixtures are keyed by GraphQL operation name and hold either the top-level
// `data` object the real API would resolve to, e.g. `{ StoryMapForm: { storyMap } }`,
// or a handler `(variables) => value | Promise<value>` for stateful scenarios.
// Plain REST calls use the optional `rest` map keyed by pathname, holding either
// a static value or a handler `(request: { path, body, headers }) => value | Promise<value>`
// (inspect `body` with `body.get(...)` when it is `FormData`).
// Handlers are invoked, awaited, and their result is cloned; static values are cloned unchanged.
// See screenshot-regression-test/README.md.

export type GraphQLVariables = Record<string, unknown>;

export type GraphQLHandler = (
  variables: GraphQLVariables | undefined
) => unknown | Promise<unknown>;

export type RestRequest = {
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
};

export type RestHandler = (request: RestRequest) => unknown | Promise<unknown>;

export type ApiFixtures = {
  rest?: Record<string, RestHandler | unknown>;
  [operation: string]: unknown;
};

let fixtures: ApiFixtures = {};

export const setApiFixtures = (next: ApiFixtures) => {
  fixtures = next;
};

export const clearApiFixtures = () => {
  fixtures = {};
};

const OPERATION_NAME = /\b(?:query|mutation|subscription)\s+(\w+)/;

export const operationName = (query: unknown) => {
  // Codegen documents are `TypedDocumentString` instances (a String subclass),
  // not primitives, so coerce before matching; otherwise every fixture lookup
  // would be "anonymous".
  const source =
    typeof query === 'string'
      ? query
      : query === null || query === undefined
        ? ''
        : String(query);
  return OPERATION_NAME.exec(source)?.[1] ?? 'anonymous';
};

// The real requestGraphQL resolves to a fresh JSON object per call; clone so a
// story mutating a fixture (redux/importer code does) cannot leak into the next
// mount of the same story. Handlers run first and only their result is cloned.
const clone = <T>(value: T): T => structuredClone(value);

const resolve = async (fixture: unknown, argument: unknown): Promise<unknown> =>
  clone(
    typeof fixture === 'function'
      ? await (fixture as (argument: unknown) => unknown)(argument)
      : fixture
  );

const pathname = (requestPath: string) => {
  try {
    return new URL(requestPath, 'http://screenshot-regression-test.local')
      .pathname;
  } catch {
    return requestPath.split(/[?#]/)[0];
  }
};

const available = () =>
  Object.keys(fixtures)
    .filter(key => key !== 'rest')
    .sort()
    .join(', ') || '(none)';

export const requestGraphQL = async (
  query: unknown,
  variables?: GraphQLVariables
): Promise<Record<string, unknown>> => {
  const operation = operationName(query);

  if (!Object.hasOwn(fixtures, operation)) {
    throw new Error(
      `[screenshot-regression-test] No GraphQL fixture for operation "${operation}". ` +
        `Add it to the story's scenario (screenshot-regression-test/fixtures/scenario.ts). ` +
        `Available fixtures: ${available()}`
    );
  }

  return (await resolve(fixtures[operation], variables)) as Record<
    string,
    unknown
  >;
};

export const request = async ({
  path,
  body,
  headers,
}: RestRequest): Promise<unknown> => {
  const key = pathname(path);
  const rest = fixtures.rest ?? {};

  if (!Object.hasOwn(rest, key)) {
    throw new Error(
      `[screenshot-regression-test] No REST fixture for "${key}". ` +
        `Available REST fixtures: ${
          Object.keys(rest).sort().join(', ') || '(none)'
        }`
    );
  }

  return resolve(rest[key], { path, body, headers });
};
