import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect } from 'vitest';

import { toSha256 } from '../parity/pinned-source.ts';
import type { IReferenceFixture } from '../reference/interfaces/i-reference-fixture.js';
import type { IOpenApiDocument, IOpenApiOperation } from './interfaces/i-openapi-document.js';
import type { IGithubAnswer } from './interfaces/i-scripted-github-api.js';
import {
  checkAgainstSchema,
  resolveParameter,
  resolveResponse,
  resolveSchema,
} from './openapi-schema-check.mts';

/** The reference fixture that pins GitHub's OpenAPI description (task 567, ruling ON-41). */
const fixtureName = 'github-rest-api-description-e4d3628f';

/** The fetch command that fills the cache. */
const fetchCommand = `pnpm reference:fetch ${fixtureName}`;

/**
 * The paths the fake departs on, skipped by the payload check.
 *
 * DEPARTURE: the description requires `head.repo` and `base.repo` to be full repository objects (about
 * ninety required fields); the fake serves `null`, and a spec test asserts exactly that.
 */
export const exemptPaths: readonly string[] = [
  '$.head.repo',
  '$.base.repo',
  '$[].head.repo',
  '$[].base.repo',
];

/**
 * Reads the pinned GitHub OpenAPI description from the reference cache, checking its SHA-256 pin.
 *
 * @returns the description.
 * @throws Error naming `pnpm reference:fetch` when the cache is missing or does not match its pin.
 */
export function loadPinnedDescription(): IOpenApiDocument {
  const referenceRoot = join(import.meta.dirname, '..', 'reference');
  const fixture = JSON.parse(
    readFileSync(join(referenceRoot, fixtureName, 'reference.json'), 'utf8'),
  ) as IReferenceFixture;
  const [pin] = fixture.tests.files;
  const cached = join(referenceRoot, '.cache', fixture.tests.cacheDirectory, pin?.path ?? '');
  if (!existsSync(cached)) {
    throw new Error(
      `The pinned GitHub OpenAPI description is not cached at ${cached}. Run: ${fetchCommand}`,
    );
  }
  const bytes = readFileSync(cached);
  if (toSha256(bytes) !== pin?.sha256) {
    throw new Error(`The cached description does not match its pin. Run: ${fetchCommand}`);
  }
  return JSON.parse(bytes.toString('utf8')) as IOpenApiDocument;
}

/**
 * Finds an operation of the description by its id.
 *
 * @param document - the description.
 * @param operationId - the `operationId`.
 * @returns the operation.
 * @throws Error when the description has no such operation.
 */
export function findOperation(document: IOpenApiDocument, operationId: string): IOpenApiOperation {
  const found = Object.values(document.paths)
    .flatMap((item) => Object.values(item))
    .find((operation) => operation.operationId === operationId);
  if (found === undefined) {
    throw new Error(`${operationId} is not in the pinned description.`);
  }
  return found;
}

/**
 * Lists the query parameters an operation declares.
 *
 * @param document - the description.
 * @param operation - the operation.
 * @returns their names.
 */
export function declaredQueryNames(
  document: IOpenApiDocument,
  operation: IOpenApiOperation,
): string[] {
  return (operation.parameters ?? [])
    .map((parameter) => resolveParameter(document, parameter))
    .filter((parameter) => parameter.in === 'query')
    .map((parameter) => parameter.name ?? '');
}

/**
 * Lists the body properties an operation declares.
 *
 * @param document - the description.
 * @param operation - the operation.
 * @returns their names.
 */
export function declaredBodyNames(
  document: IOpenApiDocument,
  operation: IOpenApiOperation,
): string[] {
  const schema = Object.values(operation.requestBody?.content ?? {})[0]?.schema;
  return Object.keys(resolveSchema(document, schema ?? {}).properties ?? {});
}

/**
 * Checks one answer against the description: its body matches the schema the description declares for
 * its status. An error with no declared body, or a status the description does not declare, is held
 * to `validation-error` (422) or `basic-error`.
 *
 * @param document - the description.
 * @param operationId - the operation answered.
 * @param answer - the status and parsed body.
 */
export function expectAnswerMatches(
  document: IOpenApiDocument,
  operationId: string,
  answer: IGithubAnswer,
): void {
  const declared = findOperation(document, operationId).responses[String(answer.status)];
  const media = Object.values(
    declared === undefined ? {} : (resolveResponse(document, declared).content ?? {}),
  )[0];
  const fallbackName = answer.status === 422 ? 'validation-error' : 'basic-error';
  const schema = media?.schema ?? document.components.schemas[fallbackName] ?? {};
  if (declared === undefined) {
    expect(answer.status, `${operationId} undeclared status`).toBeGreaterThanOrEqual(400);
  }
  expect(checkAgainstSchema({ document, exemptPaths }, schema, answer.payload, '$')).toEqual([]);
}
