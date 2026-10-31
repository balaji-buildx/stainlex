import type { IJsonObject } from '@stainlex/config';
import { describe, expect, it } from 'vitest';

import { TransformFailureKind } from '../enums/transform-failure-kind.enum.js';
import { TransformFailedException } from '../exceptions/transform-failed.exception.js';
import { SpecPointerService } from './spec-pointer.service.js';
import { TransformTargetService } from './transform-target.service.js';

const transformTargetService = new TransformTargetService(new SpecPointerService());

const errorSchema: IJsonObject = {
  type: 'object',
  properties: { message: { type: 'string' } },
};

const document: IJsonObject = {
  openapi: '3.0.3',
  paths: {
    '/users/{id}': {
      get: {
        parameters: [
          { name: 'id', in: 'path' },
          { name: 'expand', in: 'query' },
          { name: 'X-Trace', in: 'header' },
          { name: 'limit', in: 'query' },
        ],
      },
    },
  },
  components: {
    schemas: {
      ErrorTemplate: errorSchema,
      NotFound: { properties: { message: { type: 'string' } }, type: 'object' },
      Conflict: errorSchema,
      Different: { type: 'object', properties: { message: { type: 'integer' } } },
    },
  },
};

/**
 * Captures the failure a call throws.
 *
 * @param call - the call expected to throw a {@link TransformFailedException}.
 * @returns the exception.
 */
function captureFailure(call: () => unknown): TransformFailedException {
  try {
    call();
  } catch (error) {
    if (error instanceof TransformFailedException) {
      return error;
    }
    throw error;
  }
  throw new Error('the call did not fail');
}

describe('TransformTargetService', () => {
  it('$.paths["/users/{id}"].get matches and its origin pointer is #/paths/~1users~1{id}/get', () => {
    expect(transformTargetService.resolvePointers(document, '$.paths["/users/{id}"].get')).toEqual([
      '/paths/~1users~1{id}/get',
    ]);
  });

  it('[?(@.in == "query")] selects only query parameters', () => {
    expect(
      transformTargetService.resolvePointers(document, '$.paths..parameters[?(@.in == "query")]'),
    ).toEqual(['/paths/~1users~1{id}/get/parameters/1', '/paths/~1users~1{id}/get/parameters/3']);
  });

  it('a filter calling a function is refused by safe eval', () => {
    const failure = captureFailure(() =>
      transformTargetService.resolvePointers(
        document,
        '$..parameters[?(@.name.constructor.constructor("globalThis.transformEscaped = true")())]',
      ),
    );

    expect(failure.kind).toBe(TransformFailureKind.noMatch);
    expect(failure.detail).toContain('cannot be evaluated');
    expect(Reflect.get(globalThis, 'transformEscaped')).toBeUndefined();
    expect(
      captureFailure(() =>
        transformTargetService.resolvePointers(document, '$..parameters[?(Function("1")())]'),
      ).kind,
    ).toBe(TransformFailureKind.noMatch);
  });

  it('matches_schema selects every deep-equal schema except the ignore path', () => {
    expect(
      transformTargetService.resolvePointers(document, [
        {
          matches_schema: '$.components.schemas.ErrorTemplate',
          ignore: '$.components.schemas.ErrorTemplate',
        },
      ]),
    ).toEqual(['/components/schemas/NotFound', '/components/schemas/Conflict']);
  });

  it('a list target concatenates each item in order, listing a node once', () => {
    expect(
      transformTargetService.resolvePointers(document, [
        '$.components.schemas.Conflict',
        '$.openapi',
        '$.components.schemas.Conflict',
      ]),
    ).toEqual(['/components/schemas/Conflict', '/openapi']);
  });

  it('a target that matches nothing resolves to no pointer; a missing target to none either', () => {
    expect(transformTargetService.resolvePointers(document, '$.components.schemas.Nope')).toEqual(
      [],
    );
    expect(transformTargetService.resolvePointers(document, undefined)).toEqual([]);
  });

  it('a matches_schema whose template does not exist is Failed with noMatch', () => {
    const failure = captureFailure(() =>
      transformTargetService.resolvePointers(document, [
        { matches_schema: '$.components.schemas.Missing' },
      ]),
    );

    expect(failure.kind).toBe(TransformFailureKind.noMatch);
  });

  it('a source must match exactly one node', () => {
    expect(transformTargetService.resolveSource(document, '$.components.schemas.Conflict')).toBe(
      '/components/schemas/Conflict',
    );
    expect(
      captureFailure(() => transformTargetService.resolveSource(document, '$.components.schemas.*'))
        .kind,
    ).toBe(TransformFailureKind.notSingleMatch);
    expect(
      captureFailure(() => transformTargetService.resolveSource(document, '$.nothing')).kind,
    ).toBe(TransformFailureKind.noMatch);
  });

  it('a destination that does not exist resolves under each existing parent', () => {
    expect(
      transformTargetService.resolveDestinations(document, [
        '$.components.schemas.Admin',
        '$.components.schemas.Conflict',
        '$.paths["/users/{id}"].*.summary',
      ]),
    ).toEqual([
      '/components/schemas/Admin',
      '/components/schemas/Conflict',
      '/paths/~1users~1{id}/get/summary',
    ]);
  });

  it('a destination whose parent does not exist is Failed with noMatch', () => {
    expect(
      captureFailure(() =>
        transformTargetService.resolveDestinations(document, '$.components.missing.Admin'),
      ).kind,
    ).toBe(TransformFailureKind.noMatch);
  });
});
