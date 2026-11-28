import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { DiagnosticSeverity, type IOutputFile, UnwritableShapeKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { runGoOffline } from '../../test/go-process.js';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { createGoModule } from '../go.module.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const context = { generatorVersion: '0.0.0-test' };
const toolchain = new ToolchainService(new EnvService());

/** One resource with a model and a body field, each of a type the writer writes on both surfaces. */
const gadgetsSpec = `openapi: 3.0.3
info: { title: Gadgets API, version: 1.0.0 }
paths:
  /gadgets:
    post:
      operationId: createGadget
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name]
              properties:
                name: { type: string }
      responses:
        '200':
          description: The gadget.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Gadget' }
components:
  schemas:
    Gadget:
      type: object
      required: [id]
      properties:
        id: { type: string }
  securitySchemes:
    BearerAuth: { type: http, scheme: bearer }
security:
  - BearerAuth: []
`;

/** The config of `gadgetsSpec`; `{options}` is replaced with each test's Go options. */
const gadgetsConfig = `organization: { name: gadgetco }
environments:
  production: https://api.gadgets.invalid
client_settings:
  opts:
    api_key: { type: string, read_env: GADGETCO_API_KEY, auth: { security_scheme: BearerAuth } }
resources:
  gadgets:
    models: { gadget: Gadget }
    methods:
      create: post /gadgets
targets:
  go: { package_name: gadgetco, options: { go_module_path_override: example.invalid/gadgetco-go{options} } }
`;

/** The Go options of each surface, appended inside `targets.go.options`. */
const surfaceOptions: ReadonlyArray<readonly [string, string]> = [
  ['v1', ''],
  ['v2', ', enable_v2: true'],
];

describe('GoUnwritableShapeFinder (M5b task 460)', () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-shape-finder-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Builds the gadgets model with a changed spec and Go options.
   *
   * @param specYaml - the spec.
   * @param goOptions - the text appended inside `targets.go.options`.
   * @param modelsLine - the resource's `models` line, which declares the gadget model by default.
   * @returns the SDK model.
   */
  async function buildGadgetsModel(
    specYaml: string,
    goOptions: string,
    modelsLine = '    models: { gadget: Gadget }\n',
  ): Promise<ISdkModel> {
    const directory = mkdtempSync(join(root, 'fixture-'));
    writeFileSync(join(directory, 'openapi.yml'), specYaml);
    writeFileSync(
      join(directory, 'stainless.yml'),
      gadgetsConfig
        .replace('{options}', goOptions)
        .replace('    models: { gadget: Gadget }\n', modelsLine),
    );
    return buildFixtureModel(directory, ['go']);
  }

  it.each(surfaceOptions)(
    'refuses nothing and raises no Config/NotYetHonoured when no extension is set, on %s',
    async (_surface, options) => {
      const { shapes, warnings } = goWriter.inspect(await buildGadgetsModel(gadgetsSpec, options));

      expect(shapes).toEqual([]);
      expect(warnings.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([]);
    },
  );

  it.each(surfaceOptions)(
    'reports x-stainless-go-rename-response-model set to true as an Error beside its refused model, on %s',
    async (_surface, options) => {
      const spec = gadgetsSpec.replace(
        '    Gadget:\n      type: object\n',
        '    Gadget:\n      type: object\n      x-stainless-go-rename-response-model: true\n',
      );
      const { shapes, warnings } = goWriter.inspect(await buildGadgetsModel(spec, options));

      expect(shapes).toEqual([
        {
          kind: UnwritableShapeKind.notYetWritten,
          specPointer: '/components/schemas/Gadget',
          configKeyPath: null,
          owner: 'phase 3, re-check on new evidence',
          description: 'model Gadget: x-stainless-go-rename-response-model',
        },
      ]);
      expect(warnings.filter(({ code }) => code === 'Config/NotYetHonoured')).toEqual([
        {
          code: 'Config/NotYetHonoured',
          severity: DiagnosticSeverity.error,
          specPointer: '/components/schemas/Gadget',
          description:
            'model Gadget: x-stainless-go-rename-response-model is not honoured yet (F23, phase 3, re-check on new evidence)',
        },
      ]);
    },
  );

  it.each([
    [
      'v1',
      '',
      [
        'method gadgets.create: query parameter tier',
        'method gadgets.create: body parameter size',
        'model Gadget: property size',
        'model GadgetKind: an enum v1 does not write: not a string enum, renamed or nominal, or a value with no observed Go name (ON-50)',
      ],
    ],
    [
      'v2',
      ', enable_v2: true',
      [
        'method gadgets.create: query parameter tier beside a body (no pin shows one)',
        'method gadgets.create: body parameter size',
        'model Gadget: property size',
        'model GadgetKind: not a plain object, a string enum, an open enum or a discriminated union of object models used only in responses',
      ],
    ],
  ])(
    'reports x-stainless-nominal on a model, a property, a body field and a query parameter as Errors, each refused once by phase 3, on %s',
    async (_surface, options, descriptions) => {
      const nominalKind = '{ type: string, enum: [small, large], x-stainless-nominal: true }';
      const spec = gadgetsSpec
        .replace(
          '        id: { type: string }\n',
          `        id: { type: string }\n        size: ${nominalKind}\n`,
        )
        .replace(
          '                name: { type: string }\n',
          `                name: { type: string }\n                size: ${nominalKind}\n`,
        )
        .replace(
          '      operationId: createGadget\n',
          `      operationId: createGadget\n      parameters:\n        - { name: tier, in: query, schema: ${nominalKind} }\n`,
        )
        .replace('  securitySchemes:\n', `    GadgetKind: ${nominalKind}\n  securitySchemes:\n`);
      const model = await buildGadgetsModel(
        spec,
        options,
        '    models: { gadget: Gadget, gadget_kind: GadgetKind }\n',
      );
      const { shapes, warnings } = goWriter.inspect(model);

      expect(
        warnings
          .filter(({ code }) => code === 'Config/NotYetHonoured')
          .map(({ severity, specPointer }) => [severity, specPointer]),
      ).toEqual([
        [DiagnosticSeverity.error, '/components/schemas/Gadget/properties/size'],
        [DiagnosticSeverity.error, '/components/schemas/GadgetKind'],
        [DiagnosticSeverity.error, '/paths/~1gadgets/post/parameters/0'],
        [
          DiagnosticSeverity.error,
          '/paths/~1gadgets/post/requestBody/content/application~1json/schema/properties/size',
        ],
      ]);
      expect(shapes.map(({ description, owner }) => [description, owner])).toEqual(
        descriptions.map((description) => [
          description,
          description.endsWith('beside a body (no pin shows one)')
            ? 'F23 (M5)'
            : 'phase 3, re-check on new evidence',
        ]),
      );
    },
  );

  it.each([
    ['v1', '', ['model Gadget: property interval']],
    ['v2', ', enable_v2: true', ['model Gadget: property interval']],
  ])(
    'raises Go/NameNotAllowed as a Note beside the one refusal of a digit-leading enum value, owned by phase 3, on %s',
    async (_surface, options, descriptions) => {
      const spec = gadgetsSpec.replace(
        '        id: { type: string }\n',
        '        id: { type: string }\n        interval: { type: string, enum: [5m, 1h] }\n',
      );
      const { shapes, warnings } = goWriter.inspect(await buildGadgetsModel(spec, options));

      expect(shapes).toEqual(
        descriptions.map((description) => ({
          kind: UnwritableShapeKind.notYetWritten,
          specPointer: '/components/schemas/Gadget',
          configKeyPath: null,
          owner: 'phase 3, re-check on new evidence',
          description,
        })),
      );
      expect(warnings.filter(({ code }) => code === 'Go/NameNotAllowed')).toEqual([
        {
          code: 'Go/NameNotAllowed',
          severity: DiagnosticSeverity.note,
          specPointer: '/components/schemas/Gadget/properties/interval',
          description:
            "enum GadgetInterval: the value '5m' has no Go name a pinned SDK shows (ON-50)",
        },
      ]);
    },
  );

  it('refuses a client_name that is no exported Go identifier', async () => {
    const { shapes } = goWriter.inspect(
      await buildGadgetsModel(gadgetsSpec, ', client_name: acme'),
    );

    expect(shapes).toEqual([
      {
        kind: UnwritableShapeKind.notYetWritten,
        specPointer: null,
        configKeyPath: 'targets.go.options.client_name',
        owner: 'F23 (M5)',
        description: 'client name acme, which is no exported Go identifier',
      },
    ]);
  });

  it.each(surfaceOptions)(
    'names the client struct and its constructor by client_name, and the SDK builds, on %s',
    { timeout: goColdBuildTimeoutMs },
    async (surface, options) => {
      requireGoModuleCache(repositoryRoot);
      const model = await buildGadgetsModel(gadgetsSpec, `${options}, client_name: Gadgeteer`);
      const files = await goWriter.write(model, context);
      const clientFile = files.find(({ path }) => path === 'client.go')?.content ?? '';
      const directory = join(root, `client-name-${surface}`);
      writeTree(directory, files);

      expect(goWriter.inspect(model).shapes).toEqual([]);
      expect(clientFile).toContain('type Gadgeteer struct {');
      expect(clientFile).toContain('func NewGadgeteer(opts ...option.RequestOption) (r ');
      expect(clientFile).toContain('func (r *Gadgeteer) Execute(');
      expect(clientFile).not.toMatch(/\bClient\b/);
      expect(listUnformattedGoFiles(toolchain, directory)).toEqual([]);
      await expect(runGoOffline(directory, ['vet', './...'])).resolves.toBeTypeOf('string');
    },
  );
});

/**
 * Writes files under a directory.
 *
 * @param directory - the SDK's root.
 * @param files - the files.
 */
function writeTree(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    mkdirSync(dirname(join(directory, file.path)), { recursive: true });
    writeFileSync(join(directory, file.path), file.content);
  }
}
