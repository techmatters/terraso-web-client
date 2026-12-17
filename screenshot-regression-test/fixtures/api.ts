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
// Fixtures are keyed by GraphQL operation name and hold either a static
// JSON-ish value (the top-level `data` object the real API would resolve to,
// e.g. `{ StoryMapForm: { storyMap } }`) or a handler
// `(variables) => value | Promise<value>` for stateful scenarios. Plain REST
// calls use the optional `rest` map keyed by pathname, holding either a static
// JSON-ish value or a handler `(request: { path, body, headers }) => value |
// Promise<value>` (inspect `body` with `body.get(...)` when it is `FormData`).
// Static values must be `JsonValue`; handlers must match `GraphQLHandler` /
// `RestHandler`, so a handler with the wrong signature is a type error.
// Handlers are invoked and awaited, and both handler results and static values
// are cloned with `structuredClone` so a story mutating a fixture cannot leak
// into another mount. Handler and clone failures include the fixture label and
// preserve the original error as `cause`; missing fixtures list the available
// keys and point at the story's `setApiFixtures` call.
// See screenshot-regression-test/README.md.

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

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

export type RestFixtures = Record<string, RestHandler | JsonValue>;

export type ApiFixtures = {
  rest?: RestFixtures;
  [operation: string]: GraphQLHandler | JsonValue | RestFixtures | undefined;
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

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const fixtureError = (label: string, detail: string, cause: unknown) =>
  new Error(
    `[screenshot-regression-test] fixture "${label}" ${detail}: ${errorMessage(cause)}`,
    { cause }
  );

const invoke = async <TArgument>(
  label: string,
  handler: (argument: TArgument) => unknown | Promise<unknown>,
  argument: TArgument
): Promise<unknown> => {
  try {
    return await handler(argument);
  } catch (error) {
    throw fixtureError(label, 'failed', error);
  }
};

const clone = (label: string, value: unknown): unknown => {
  try {
    return structuredClone(value);
  } catch (error) {
    throw fixtureError(
      label,
      'returned a non-structured-cloneable result',
      error
    );
  }
};

// The real requestGraphQL resolves to a fresh JSON object per call; clone so a
// story mutating a fixture (redux/importer code does) cannot leak into the next
// mount of the same story. Handlers run first and only their result is cloned.
const resolve = async <TArgument>(
  label: string,
  fixture:
    | JsonValue
    | RestFixtures
    | ((argument: TArgument) => unknown | Promise<unknown>),
  argument: TArgument
): Promise<unknown> => {
  const value =
    typeof fixture === 'function'
      ? await invoke(label, fixture, argument)
      : fixture;
  return clone(label, value);
};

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
  const fixture = fixtures[operation];

  if (!Object.hasOwn(fixtures, operation) || fixture === undefined) {
    throw new Error(
      `[screenshot-regression-test] No GraphQL fixture for operation "${operation}". ` +
        `Add it to the story's setApiFixtures call. ` +
        `Available fixtures: ${available()}`
    );
  }

  return (await resolve(operation, fixture, variables)) as Record<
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

  return resolve(key, rest[key], { path, body, headers });
};
