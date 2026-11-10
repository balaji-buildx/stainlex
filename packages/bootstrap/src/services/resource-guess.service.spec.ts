import { type IOpenApiDocument, type IOpenApiPathItem } from '@stainlex/openapi';
import { describe, expect, it } from 'vitest';

import { createTestBootstrapModule } from './bootstrap.spec-support.js';
import type { IGuessedResource } from '../interfaces/i-guessed-resource.js';

const { resourceGuessService } = createTestBootstrapModule();

/** Builds a document whose `paths` keys are in the order given. */
function documentOf(paths: Array<[string, IOpenApiPathItem]>): IOpenApiDocument {
  return { openapi: '3.1.0', info: { title: 'Test' }, paths: Object.fromEntries(paths) };
}

/** Lists `path method` for every operation placed in a resource, depth first. */
function describePlacements(resource: IGuessedResource): string[] {
  return [
    ...resource.operations.map((operation) => `${operation.method} ${operation.path}`),
    ...resource.subresources.flatMap(describePlacements),
  ];
}

describe('ResourceGuessService', () => {
  it('lists an operation whose only response is default as unspecified, outside the tree', () => {
    const guess = resourceGuessService.guess(
      documentOf([
        ['/a', { get: { responses: { default: { description: 'x' } } } }],
        [
          '/b',
          { get: { responses: { '200': { description: 'x' }, default: { description: 'x' } } } },
        ],
      ]),
    );

    expect(guess.unspecifiedOperations.map(({ path }) => path)).toEqual(['/a']);
    expect(guess.resources.map(({ name }) => name)).toEqual(['b']);
  });

  it('strips the shared /v1 prefix', () => {
    const guess = resourceGuessService.guess(
      documentOf([
        ['/v1/accounts', { get: {} }],
        ['/v1/accounts/{id}', { get: {} }],
        ['/v1/cards', { get: {} }],
      ]),
    );

    expect(guess.resources.map((resource) => resource.name)).toEqual(['accounts', 'cards']);
    expect(guess.topLevelOperations).toEqual([]);
  });

  it('keeps a lone path literal rather than stripping it away', () => {
    const guess = resourceGuessService.guess(documentOf([['/v1/accounts', { get: {} }]]));

    expect(guess.resources.map((resource) => resource.name)).toEqual(['accounts']);
  });

  it('nests /accounts/{id}/cards as accounts.subresources.cards', () => {
    const guess = resourceGuessService.guess(
      documentOf([
        ['/accounts', { get: {} }],
        ['/accounts/{id}/cards', { get: {} }],
      ]),
    );

    const [accounts] = guess.resources;
    expect(accounts?.name).toBe('accounts');
    expect(accounts?.operations.map((operation) => operation.path)).toEqual(['/accounts']);
    expect(accounts?.subresources.map((resource) => resource.name)).toEqual(['cards']);
    expect(accounts?.subresources[0]?.operations[0]).toMatchObject({
      path: '/accounts/{id}/cards',
      isItem: false,
      lastLiteralSegment: 'cards',
    });
  });

  it('falls back to the first tag', () => {
    const guess = resourceGuessService.guess(
      documentOf([['/{id}', { get: { tags: ['Ssh Keys', 'Other'] } }]]),
    );

    expect(guess.resources.map((resource) => resource.name)).toEqual(['ssh_keys']);
    expect(guess.resources[0]?.operations[0]).toMatchObject({ isItem: true });
  });

  it('makes an untagged parameter-only path a top-level method', () => {
    const guess = resourceGuessService.guess(documentOf([['/{id}', { delete: {} }]]));

    expect(guess.resources).toEqual([]);
    expect(guess.topLevelOperations).toHaveLength(1);
    expect(guess.topLevelOperations[0]).toMatchObject({
      path: '/{id}',
      method: 'delete',
      lastLiteralSegment: null,
    });
  });

  it('gives the same order for shuffled input', () => {
    const entries: Array<[string, IOpenApiPathItem]> = [
      ['/b/{id}', { patch: {}, get: {} }],
      ['/a', { post: {}, get: {} }],
      ['/b', { head: {}, delete: {}, get: {} }],
      ['/a/{id}/c', { trace: {}, options: {}, put: {} }],
    ];
    const reversed = [...entries].reverse();
    const first = resourceGuessService.guess(documentOf(entries));
    const second = resourceGuessService.guess(documentOf(reversed));

    expect(second).toEqual(first);
    expect(first.resources.map((resource) => resource.name)).toEqual(['a', 'b']);
    expect(first.resources.flatMap(describePlacements)).toEqual([
      'get /a',
      'post /a',
      'put /a/{id}/c',
      'options /a/{id}/c',
      'trace /a/{id}/c',
      'get /b',
      'delete /b',
      'head /b',
      'get /b/{id}',
      'patch /b/{id}',
    ]);
  });
});
