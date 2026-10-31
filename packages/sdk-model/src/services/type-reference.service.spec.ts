import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createOpenapiModule, type ISpecDocument } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import { TypeReferenceService } from './type-reference.service.js';

const fixtureRoot = fileURLToPath(new URL('../../../../test/fixtures/', import.meta.url));
const openapiModule = createOpenapiModule(createSourcePositionsModule().yamlSourceService);
const typeReferenceService = new TypeReferenceService(openapiModule.referenceResolverService);
const unknownType = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.unknown,
  isNullable: false,
};
const stringType = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  isNullable: false,
};

/**
 * Loads a spec fixture into a schema context with the given declared models.
 *
 * @param relativePath - a file under `test/fixtures/`.
 * @param modelNamesByReference - the declared models, by canonical reference.
 * @returns the context, with an empty collector of its own.
 */
async function loadContext(
  relativePath: string,
  modelNamesByReference: ReadonlyMap<string, string> = new Map(),
): Promise<ISchemaContext> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec: ISpecDocument | null = await openapiModule.specLoaderService.load(
    {
      specPaths: [join(fixtureRoot, relativePath)],
      allowRemoteRefs: false,
      transforms: [],
      configPositions: null,
    },
    collector,
  );
  if (spec === null) {
    throw new Error(`${relativePath} did not load`);
  }
  return { spec, collector, modelNamesByReference };
}

describe('TypeReferenceService', () => {
  it('a reference to a declared model is a model reference, not an expansion', async () => {
    const context = await loadContext(
      'acme/m0/openapi.yml',
      new Map([['#/components/schemas/Account', 'Account']]),
    );

    expect(
      typeReferenceService.buildTypeReference({ $ref: '#/components/schemas/Account' }, context),
    ).toEqual({ kind: TypeReferenceKind.model, name: 'Account', isNullable: false });
  });

  it('an undeclared reference expands inline, keeping nullability and required', async () => {
    const context = await loadContext('acme/m0/openapi.yml');

    expect(
      typeReferenceService.buildTypeReference({ $ref: '#/components/schemas/Account' }, context),
    ).toEqual({
      kind: TypeReferenceKind.object,
      isNullable: false,
      properties: [
        { wireName: 'id', type: stringType, isRequired: true, description: null },
        { wireName: 'name', type: stringType, isRequired: true, description: null },
        {
          wireName: 'nickname',
          type: { ...stringType, isNullable: true },
          isRequired: true,
          description: null,
        },
      ],
    });
  });

  it('an array of integers is an array reference', async () => {
    const context = await loadContext('acme/m0/openapi.yml');

    expect(
      typeReferenceService.buildTypeReference(
        { type: 'array', items: { type: 'integer' } },
        context,
      ),
    ).toEqual({
      kind: TypeReferenceKind.array,
      isNullable: false,
      items: { ...stringType, primitive: PrimitiveKind.integer },
    });
  });

  it('a dangling reference raises OAS/ReferenceNotFound and becomes unknown', async () => {
    const context = await loadContext('openapi/dangling-reference.yaml');

    expect(
      typeReferenceService.buildTypeReference({ $ref: '#/components/schemas/Nope' }, context),
    ).toEqual(unknownType);
    expect(context.collector.list().map((diagnostic) => diagnostic.code)).toEqual([
      'OAS/ReferenceNotFound',
    ]);
  });

  it('an undeclared self-referencing schema stops at the cycle instead of recursing', async () => {
    const context = await loadContext('openapi/self-referencing.yaml');

    expect(
      typeReferenceService.buildTypeReference({ $ref: '#/components/schemas/Node' }, context),
    ).toEqual({
      kind: TypeReferenceKind.object,
      isNullable: false,
      properties: [{ wireName: 'next', type: unknownType, isRequired: false, description: null }],
    });
    expect(context.collector.list()).toEqual([]);
  });

  it('an alias whose schema is a $ref to a declared model resolves to that model', async () => {
    const context = await loadContext(
      'sdk-model/reference-chain.yaml',
      new Map([['#/components/schemas/Account', 'Account']]),
    );

    expect(
      typeReferenceService.buildTypeReference(
        { $ref: '#/components/schemas/AccountAlias' },
        context,
      ),
    ).toEqual({ kind: TypeReferenceKind.model, name: 'Account', isNullable: false });
    expect(context.collector.list()).toEqual([]);
  });

  it('a dangling second hop raises OAS/ReferenceNotFound and becomes unknown', async () => {
    const context = await loadContext('sdk-model/reference-chain.yaml');

    expect(
      typeReferenceService.buildTypeReference(
        { $ref: '#/components/schemas/BrokenAlias' },
        context,
      ),
    ).toEqual(unknownType);
    expect(
      context.collector.list().map((diagnostic) => [diagnostic.code, diagnostic.message]),
    ).toEqual([
      [
        'OAS/ReferenceNotFound',
        "The reference '#/components/schemas/Nope' points at nothing in this spec.",
      ],
    ]);
  });

  it('resolveSchema follows a chain of references to the schema at its end', async () => {
    const context = await loadContext('sdk-model/reference-chain.yaml');

    expect(
      typeReferenceService.resolveSchema(
        { $ref: '#/components/schemas/AccountCreateBodyAlias' },
        context,
      )?.required,
    ).toEqual(['name']);
  });
});
