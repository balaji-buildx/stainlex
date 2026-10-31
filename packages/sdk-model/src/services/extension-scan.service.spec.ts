import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  honouredKeys,
  type ITransformConfig,
  KeyOwnershipRegistryService,
  keyOwnership,
  KeyPathService,
  undocumentedEffectKeys,
  UnhonouredKeyReportService,
} from '@stainlex/config';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { createOpenapiModule } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import { extensionCatalogue } from '../constants/extension-catalogue.constant.js';
import type { IExtensionScanContext } from '../interfaces/i-extension-scan-context.js';
import { ExtensionScanService } from './extension-scan.service.js';

const { yamlSourceService } = createSourcePositionsModule();
const openapiModule = createOpenapiModule(yamlSourceService);
const keyPathService = new KeyPathService();
const keyOwnershipRegistryService = new KeyOwnershipRegistryService(keyOwnership, keyPathService);
const unhonouredKeyReportService = new UnhonouredKeyReportService(
  keyOwnershipRegistryService,
  keyPathService,
  honouredKeys,
  undocumentedEffectKeys,
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-extension-scan-'));
const typescriptOnly: IExtensionScanContext = {
  enabledTargets: ['typescript'],
  generatedTargets: ['typescript'],
};

interface IScanOptions {
  context?: IExtensionScanContext;
  transforms?: readonly ITransformConfig[];
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Loads a spec and scans it with nothing honoured, so every catalogued extension at a valid
 * placement is `Config/NotYetHonoured`.
 *
 * @param specLines - the spec after its `openapi` and `info` header, already indented.
 * @param options - the scan context and any transforms.
 * @returns every diagnostic the scan raised.
 */
async function scan(
  specLines: readonly string[],
  options: IScanOptions = {},
): Promise<readonly IDiagnostic[]> {
  const specPath = join(temporaryDirectory, 'openapi.yml');
  writeFileSync(
    specPath,
    ['openapi: 3.0.3', 'info: { title: T, version: "1" }', ...specLines].join('\n'),
  );
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  const spec = await openapiModule.specLoaderService.load(
    {
      specPaths: [specPath],
      allowRemoteRefs: false,
      transforms: options.transforms ?? [],
      configPositions: null,
    },
    collector,
  );
  if (spec === null) {
    throw new Error(`the spec did not load: ${JSON.stringify(collector.list())}`);
  }
  new ExtensionScanService(
    openapiModule.specPointerService,
    keyOwnershipRegistryService,
    unhonouredKeyReportService,
    [],
  ).scan(spec, options.context ?? typescriptOnly, collector);
  return collector.list();
}

const accountSchema = [
  'paths: {}',
  'components:',
  '  schemas:',
  '    Account:',
  '      type: object',
  '      properties:',
  '        id: { type: string }',
];

describe('the extension catalogue', () => {
  it('holds F8 table rows: 29 unique extensions, each with a placement and an owner', () => {
    const names = extensionCatalogue.map(({ name }) => name);

    expect(extensionCatalogue).toHaveLength(29);
    expect(new Set(names).size).toBe(29);
    expect(
      extensionCatalogue.every(({ placements, owner }) => placements.length > 0 && owner !== ''),
    ).toBe(true);
  });
});

describe('ExtensionScanService', () => {
  it('f8-acceptance-3: x-stainless-modle warns suggesting x-stainless-model', async () => {
    const diagnostics = await scan([...accountSchema, '      x-stainless-modle: true']);

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      code: 'Config/UndocumentedKey',
      severity: DiagnosticSeverity.warning,
      fix: 'Did you mean x-stainless-model?',
    });
    expect(diagnostics[0]?.location.spec?.jsonPointer).toBe(
      '/components/schemas/Account/x-stainless-modle',
    );
  });

  it('x-stainless-variantName on an operation is OAS/ExtensionMisplaced naming the union-variant placement', async () => {
    const diagnostics = await scan([
      'paths:',
      '  /accounts:',
      '    get:',
      '      x-stainless-variantName: Foo',
      '      responses: { "200": { description: ok } }',
    ]);

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      code: 'OAS/ExtensionMisplaced',
      severity: DiagnosticSeverity.warning,
    });
    expect(diagnostics[0]?.message).toContain('unionVariant');
    expect(diagnostics[0]?.location.spec?.jsonPointer).toBe(
      '/paths/~1accounts/get/x-stainless-variantName',
    );
  });

  it('x-stainless-terraform-configurability with terraform not enabled is a Config/NotYetHonoured note', async () => {
    const diagnostics = await scan([
      ...accountSchema,
      '        name: { type: string, x-stainless-terraform-configurability: computed }',
    ]);

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.note,
    });
  });

  it('a not-yet-honoured extension is a Warning when its target has no writer, an Error when its output would change', async () => {
    const lines = [
      ...accountSchema,
      '        name: { type: string, x-stainless-terraform-configurability: computed }',
    ];
    const unshipped = await scan(lines, {
      context: { enabledTargets: ['typescript', 'terraform'], generatedTargets: ['typescript'] },
    });
    const generated = await scan(lines, {
      context: { enabledTargets: ['terraform'], generatedTargets: ['terraform'] },
    });
    const featureOwned = await scan([...accountSchema, '      x-stainless-skip: true']);

    expect(unshipped[0]?.severity).toBe(DiagnosticSeverity.warning);
    expect(generated[0]?.severity).toBe(DiagnosticSeverity.error);
    expect(featureOwned[0]).toMatchObject({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
    });
  });

  it('an extension a transform adds is scanned, one it removes is not', async () => {
    const diagnostics = await scan(
      [...accountSchema, '    Old:', '      type: object', '      x-stainless-bogus: true'],
      {
        transforms: [
          {
            command: 'merge',
            args: { target: '$.components.schemas.Account', value: { 'x-stainless-nope': 1 } },
          },
          { command: 'remove', args: { target: '$.components.schemas.Old' } },
        ],
      },
    );

    expect(diagnostics.map(({ code }) => code)).toEqual(['Config/UndocumentedKey']);
    expect(diagnostics[0]?.message).toContain('x-stainless-nope');
  });

  it('reads an extension on a schema that a request body references as a request-body schema', async () => {
    const diagnostics = await scan([
      'paths:',
      '  /accounts:',
      '    post:',
      '      requestBody:',
      '        content:',
      '          application/json:',
      '            schema: { $ref: "#/components/schemas/Create" }',
      '      responses: { "200": { description: ok } }',
      'components:',
      '  schemas:',
      '    Create: { type: object, x-stainless-param: false }',
      '    Other: { type: object, x-stainless-param: false }',
    ]);

    expect(diagnostics.map(({ code, location }) => [code, location.spec?.jsonPointer])).toEqual([
      ['Config/NotYetHonoured', '/components/schemas/Create/x-stainless-param'],
      ['OAS/ExtensionMisplaced', '/components/schemas/Other/x-stainless-param'],
    ]);
  });

  it('places extensions on a property, an enum, a union variant, a parameter, a media type and a security scheme', async () => {
    const diagnostics = await scan([
      'paths:',
      '  /accounts:',
      '    get:',
      '      parameters:',
      '        - { name: a, in: query, schema: { type: string }, x-stainless-soft-required: true }',
      '      responses:',
      '        "200":',
      '          description: ok',
      '          content:',
      '            application/json: { x-stainless-only: [go], schema: { type: string } }',
      'components:',
      '  securitySchemes:',
      '    key: { type: apiKey, in: header, name: k, x-stainless-auth: { scheme_keyword: Token } }',
      '  schemas:',
      '    Kind: { type: string, enum: [a], x-stainless-const: true, x-stainless-renameMap: { b: a } }',
      '    Either:',
      '      oneOf:',
      '        - { type: string, x-stainless-variantName: Text }',
      '    Page:',
      '      type: object',
      '      properties:',
      '        data: { type: array, items: { type: string }, x-stainless-collection-type: set }',
    ]);

    expect(diagnostics.map(({ code }) => code)).toEqual(Array(7).fill('Config/NotYetHonoured'));
  });

  it('x-stainless-const on a multi-member enum is OAS/ExtensionMisplaced', async () => {
    const diagnostics = await scan([
      'paths: {}',
      'components:',
      '  schemas:',
      '    Kind: { type: string, enum: [a, b], x-stainless-const: true }',
    ]);

    expect(diagnostics.map(({ code }) => code)).toEqual(['OAS/ExtensionMisplaced']);
  });

  it('a value of the wrong JSON kind with no owner code is OAS/ExtensionShapeInvalid', async () => {
    const diagnostics = await scan([
      'paths: {}',
      'components:',
      '  schemas:',
      '    Kind: { type: string, x-stainless-deprecation-message: 3 }',
      '    Any: { x-stainless-any: false }',
    ]);

    expect(diagnostics.map(({ code, severity }) => [code, severity])).toEqual([
      ['OAS/ExtensionShapeInvalid', DiagnosticSeverity.warning],
      ['OAS/ExtensionShapeInvalid', DiagnosticSeverity.warning],
    ]);
  });

  it('does not read x-stainless keys inside an example or a property that is named like one', async () => {
    const diagnostics = await scan([
      'paths: {}',
      'components:',
      '  schemas:',
      '    Odd:',
      '      type: object',
      '      example: { x-stainless-bogus: 1 }',
      '      properties:',
      '        x-stainless-bogus: { type: string }',
    ]);

    expect(diagnostics).toEqual([]);
  });
});
