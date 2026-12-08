import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { type IOpenApiDocument, type IOpenApiPathItem } from '@stainlex/openapi';
import { describe, expect, it } from 'vitest';

import { createTestBootstrapModule } from './bootstrap.spec-support.js';
import type { IMethodGuess } from '../interfaces/i-method-guess.js';
import type { INamedResource } from '../interfaces/i-named-resource.js';

const { resourceGuessService, methodGuessService } = createTestBootstrapModule();

/** Builds a document whose `paths` keys are in the order given. */
function documentOf(paths: Array<[string, IOpenApiPathItem]>): IOpenApiDocument {
  return { openapi: '3.1.0', info: { title: 'Test' }, paths: Object.fromEntries(paths) };
}

/** What `nameMethodsOf` returns: the named tree and the collector that heard its warnings. */
interface INamedMethodsRun {
  named: IMethodGuess;
  collector: DiagnosticCollector;
}

/** Guesses resources, then names the methods, with a fresh collector. */
function nameMethodsOf(paths: Array<[string, IOpenApiPathItem]>): INamedMethodsRun {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const named = methodGuessService.nameMethods(
    resourceGuessService.guess(documentOf(paths)),
    collector,
  );
  return { named, collector };
}

/** Lists `method path -> name` for a resource's methods, depth first. */
function describeNames(resource: INamedResource): string[] {
  return [
    ...resource.methods.map(
      ({ name, operation }) => `${operation.method} ${operation.path} ${name}`,
    ),
    ...resource.subresources.flatMap(describeNames),
  ];
}

describe('MethodGuessService', () => {
  it('names GET, GET item and POST list, retrieve and create', () => {
    const { named, collector } = nameMethodsOf([
      ['/accounts', { get: {}, post: {} }],
      ['/accounts/{id}', { get: {}, put: {}, patch: { operationId: 'patchIt' }, delete: {} }],
      ['/accounts/{id}/close', { post: {} }],
    ]);

    expect(named.resources.flatMap(describeNames)).toEqual([
      'get /accounts list',
      'post /accounts create',
      'get /accounts/{id} retrieve',
      'put /accounts/{id} update',
      'delete /accounts/{id} delete',
      'patch /accounts/{id} patch_it',
      'post /accounts/{id}/close create',
    ]);
    expect(collector.list().map(({ code }) => code)).toEqual(['Name/Collision']);
  });

  it('names an operation with no operationId <method>_<last literal segment>', () => {
    const { named } = nameMethodsOf([
      ['/accounts', { get: {} }],
      ['/accounts/{id}/close', { options: {} }],
      ['/{id}', { head: {} }],
    ]);

    expect(named.resources.flatMap(describeNames)).toEqual([
      'get /accounts list',
      'options /accounts/{id}/close options_close',
    ]);
    expect(named.topLevelMethods.map(({ name }) => name)).toEqual(['head']);
  });

  it('falls back to operationId on a collision before numbering', () => {
    const { named } = nameMethodsOf([
      ['/accounts/{id}', { patch: { operationId: 'patchAccount' }, put: {} }],
      ['/accounts', { get: {} }],
    ]);

    expect(named.resources.flatMap(describeNames)).toEqual([
      'get /accounts list',
      'put /accounts/{id} update',
      'patch /accounts/{id} patch_account',
    ]);
  });

  it('numbers a duplicate whose operationId is missing or taken, in sorted order', () => {
    const { named } = nameMethodsOf([
      ['/a/{id}', { put: {}, patch: {}, delete: {}, get: {} }],
      ['/a', { get: { operationId: 'list' } }],
    ]);

    expect(named.resources.flatMap(describeNames)).toEqual([
      'get /a list',
      'get /a/{id} retrieve',
      'put /a/{id} update',
      'delete /a/{id} delete',
      'patch /a/{id} update_2',
    ]);
  });

  it('raises one Name/Collision warning per renamed method', () => {
    const { collector } = nameMethodsOf([
      ['/a', { get: {}, post: {} }],
      ['/a/{id}', { put: {}, patch: {}, post: { operationId: 'create' } }],
      ['/a/{id}/b', { get: { operationId: 'x' } }],
    ]);

    const warnings = collector.list();
    expect(warnings).toHaveLength(2);
    expect(warnings.map(({ code, severity }) => `${code} ${severity}`)).toEqual([
      'Name/Collision warning',
      'Name/Collision warning',
    ]);
    expect(warnings.map(({ message }) => message).sort()).toEqual([
      expect.stringContaining('PATCH /a/{id} would be named update'),
      expect.stringContaining('POST /a/{id} would be named create'),
    ]);
  });

  it('locates a Name/Collision warning at the spec position of the renamed operation', () => {
    const location = {
      file: 'spec.yml',
      line: 9,
      column: 5,
      jsonPointer: '/paths/~1a~1{id}/patch',
    };
    const collector = new DiagnosticCollector(diagnosticCatalogue);

    methodGuessService.nameMethods(
      resourceGuessService.guess(documentOf([['/a/{id}', { put: {}, patch: {} }]]), {
        positionOf: (jsonPointer) => (jsonPointer === location.jsonPointer ? location : null),
        configOriginOf: () => null,
      }),
      collector,
    );

    expect(collector.list().map((diagnostic) => diagnostic.location.spec)).toEqual([location]);
  });

  it('keeps the same names for shuffled input', () => {
    const entries: Array<[string, IOpenApiPathItem]> = [
      ['/a/{id}', { put: {}, patch: {} }],
      ['/a', { get: {}, post: {} }],
    ];

    expect(nameMethodsOf([...entries].reverse()).named).toEqual(nameMethodsOf(entries).named);
  });
});
