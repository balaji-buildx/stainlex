import type { IOpenApiDocument } from '@stainlex/openapi';
import { describe, expect, it } from 'vitest';

import { createTestBootstrapModule } from './bootstrap.spec-support.js';

const { resourceGuessService, specWalkService } = createTestBootstrapModule();

describe('SpecWalkService', () => {
  it('sorts schemas by component name in code-point order', () => {
    const document: IOpenApiDocument = {
      openapi: '3.1.0',
      info: { title: 'Test' },
      components: { schemas: { b: {}, B: {}, a: {} } },
    };

    expect(specWalkService.listSchemas(document).map((entry) => entry.name)).toEqual([
      'B',
      'a',
      'b',
    ]);
  });

  it('sorts paths in code-point order, so /B comes before /a', () => {
    const document: IOpenApiDocument = {
      openapi: '3.1.0',
      info: { title: 'Test' },
      paths: { '/a': { get: {} }, '/B': { get: {} } },
    };

    expect(specWalkService.listOperations(document).map((entry) => entry.path)).toEqual([
      '/B',
      '/a',
    ]);
  });

  it('skips x- extension keys under paths', () => {
    const document: IOpenApiDocument = {
      openapi: '3.1.0',
      info: { title: 'Test' },
      paths: { 'x-internal': { get: {} }, '/a': { get: {} } },
    };

    expect(specWalkService.listOperations(document).map((entry) => entry.path)).toEqual(['/a']);
  });

  it('caps the shared prefix so every path keeps a literal segment', () => {
    const document: IOpenApiDocument = {
      openapi: '3.1.0',
      info: { title: 'Test' },
      paths: { '/v1/a': { get: {} }, '/v1/a/{id}': { get: {} } },
    };

    const guess = resourceGuessService.guess(document);

    expect(guess.resources.map((resource) => resource.name)).toEqual(['a']);
    expect(guess.resources[0]?.operations).toHaveLength(2);
  });

  it('leaves out an operation whose only response is default', () => {
    const document: IOpenApiDocument = {
      openapi: '3.1.0',
      info: { title: 'Test' },
      paths: {
        '/a': { get: { responses: { default: { description: 'x' } } } },
        '/b': {
          get: { responses: { '200': { description: 'x' }, default: { description: 'x' } } },
        },
      },
    };

    expect(specWalkService.listOperations(document).map((entry) => entry.path)).toEqual(['/b']);
  });

  it('gives each operation its spec location when positions are given', () => {
    const document: IOpenApiDocument = {
      openapi: '3.1.0',
      info: { title: 'Test' },
      paths: { '/a/{id}': { get: {} } },
    };
    const location = { file: 'spec.yml', line: 4, column: 5, jsonPointer: '/paths/~1a~1{id}/get' };
    const positions = {
      positionOf: (jsonPointer: string): typeof location | null =>
        jsonPointer === location.jsonPointer ? location : null,
      configOriginOf: (): null => null,
    };

    expect(specWalkService.listOperations(document, positions)[0]?.location).toEqual(location);
    expect(specWalkService.listOperations(document)[0]?.location).toBeNull();
  });
});
