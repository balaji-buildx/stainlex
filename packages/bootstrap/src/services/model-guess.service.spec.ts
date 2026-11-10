import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import type {
  IOpenApiDocument,
  IOpenApiOperation,
  IOpenApiPathItem,
  IOpenApiSchema,
} from '@stainlex/openapi';
import { describe, expect, it } from 'vitest';

import { createBootstrapModule } from '../bootstrap.module.js';
import { ModelSelectionSource } from '../enums/model-selection-source.enum.js';
import type { IModelGuess } from '../interfaces/i-model-guess.js';
import type { IModelResource } from '../interfaces/i-model-resource.js';

const { resourceGuessService, methodGuessService, modelGuessService } = createBootstrapModule();

/** A GET operation whose 200 JSON body is the schema. */
function jsonResponse(schema: IOpenApiSchema): IOpenApiOperation {
  return { responses: { '200': { content: { 'application/json': { schema } } } } };
}

/** A `$ref` schema to a component. */
function ref(name: string): IOpenApiSchema {
  return { $ref: `#/components/schemas/${name}` };
}

/** Builds a document whose `paths` keys are in the order given. */
function documentOf(
  paths: Array<[string, IOpenApiPathItem]>,
  schemas: Record<string, IOpenApiSchema>,
): IOpenApiDocument {
  return {
    openapi: '3.1.0',
    info: { title: 'Test' },
    paths: Object.fromEntries(paths),
    components: { schemas },
  };
}

/** Guesses resources, names methods, then chooses models. */
function guessModelsOf(document: IOpenApiDocument): IModelGuess {
  const methods = methodGuessService.nameMethods(
    resourceGuessService.guess(document),
    new DiagnosticCollector(diagnosticCatalogue),
  );
  return modelGuessService.guessModels(document, methods);
}

/** Lists `resource.path:model` for every model, depth first. */
function describeModels(resource: IModelResource, parent = ''): string[] {
  const path = parent === '' ? resource.name : `${parent}.${resource.name}`;
  return [
    ...resource.models.map(({ name }) => `${path}:${name}`),
    ...resource.subresources.flatMap((child) => describeModels(child, path)),
  ];
}

describe('ModelGuessService', () => {
  it('declares accounts.models.account from the retrieve response', () => {
    const guess = guessModelsOf(
      documentOf(
        [
          ['/accounts', { get: jsonResponse({ type: 'array', items: ref('Account') }), post: {} }],
          ['/accounts/{id}', { get: jsonResponse(ref('Account')) }],
        ],
        { Account: { type: 'object' } },
      ),
    );

    expect(guess.resources.flatMap((resource) => describeModels(resource))).toEqual([
      'accounts:account',
    ]);
    expect(guess.resources[0]?.models[0]).toEqual({
      name: 'account',
      componentName: 'Account',
      reference: '#/components/schemas/Account',
      source: ModelSelectionSource.retrieveResponse,
    });
    expect(guess.shared).toEqual([]);
  });

  it('reads the create response when retrieve names no component, and ignores inline schemas', () => {
    const guess = guessModelsOf(
      documentOf(
        [
          ['/accounts', { post: jsonResponse(ref('Account')) }],
          ['/accounts/{id}', { get: jsonResponse({ type: 'object' }) }],
          ['/tags', { post: jsonResponse({ type: 'object' }) }],
        ],
        { Account: { type: 'object' } },
      ),
    );

    expect(guess.resources.flatMap((resource) => describeModels(resource))).toEqual([
      'accounts:account',
    ]);
    expect(guess.resources[0]?.models[0]?.source).toBe(ModelSelectionSource.createResponse);
  });

  it('declares a component referenced at exactly 3 pointers and not at 2', () => {
    const guess = guessModelsOf(
      documentOf(
        [
          [
            '/items',
            {
              get: jsonResponse({ properties: { value: ref('Money') } }),
              post: {
                requestBody: { content: { 'application/json': { schema: ref('Money') } } },
                ...jsonResponse({ properties: { tag: ref('Tag') } }),
              },
            },
          ],
          [
            '/items/{id}',
            { get: jsonResponse({ properties: { value: ref('Money'), tag: ref('Tag') } }) },
          ],
        ],
        { Money: { type: 'object' }, Tag: { type: 'object' } },
      ),
    );

    expect(guess.resources.flatMap((resource) => describeModels(resource))).toEqual([
      'items:money',
    ]);
    expect(guess.resources[0]?.models[0]?.source).toBe(ModelSelectionSource.repeatedReference);
  });

  it('moves a two-resource component to $shared', () => {
    const guess = guessModelsOf(
      documentOf(
        [
          ['/accounts/{id}', { get: jsonResponse(ref('Account')) }],
          ['/payments', { post: jsonResponse(ref('Account')) }],
        ],
        { Account: { type: 'object' } },
      ),
    );

    expect(guess.shared.map(({ name }) => name)).toEqual(['account']);
    expect(guess.resources.flatMap((resource) => describeModels(resource))).toEqual([]);
  });

  it('does not count a self reference, a dangling reference or a repeated component no resource uses', () => {
    const guess = guessModelsOf(
      documentOf([['/nodes', { get: jsonResponse({ properties: { x: ref('Missing') } }) }]], {
        Node: { properties: { a: ref('Node'), b: ref('Node'), c: ref('Node') } },
        Hidden: { type: 'object' },
        Holder: { properties: { a: ref('Hidden'), b: ref('Hidden'), c: ref('Hidden') } },
      }),
    );

    expect(guess.resources.flatMap((resource) => describeModels(resource))).toEqual([]);
    expect(guess.shared).toEqual([]);
  });

  it('gives the same models for shuffled paths and components', () => {
    const entries: Array<[string, IOpenApiPathItem]> = [
      ['/b/{id}', { get: jsonResponse(ref('B')) }],
      ['/a/{id}', { get: jsonResponse(ref('A')) }],
      ['/c/{id}', { get: jsonResponse(ref('A')) }],
    ];
    const first = guessModelsOf(documentOf(entries, { A: {}, B: {} }));
    const second = guessModelsOf(documentOf([...entries].reverse(), { B: {}, A: {} }));

    expect(second).toEqual(first);
    expect(first.shared.map(({ name }) => name)).toEqual(['a']);
    expect(first.resources.flatMap((resource) => describeModels(resource))).toEqual(['b:b']);
  });
});
