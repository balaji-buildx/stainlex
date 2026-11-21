import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { runGoOffline } from '../../test/go-process.js';
import { createGoModule } from '../go.module.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/** The Go tests written beside the SDKs under test: support files, never shipped. */
const goTestsDirectory = fileURLToPath(new URL('../../test/go-tests/', import.meta.url));
const context = { generatorVersion: '0.0.0-test' };
const toolchain = new ToolchainService(new EnvService());

/** A header parameter holding an optional list of a declared closed enum: refused (no pin). */
const featureHeader =
  "        - { name: x-feature, in: header, description: The features to turn on., schema: { type: array, items: { $ref: '#/components/schemas/Feature' } } }";

/** The response every notes method returns. */
const noteResponse = [
  '      responses:',
  "        '200':",
  '          description: The note.',
  '          content:',
  '            application/json:',
  "              schema: { $ref: '#/components/schemas/Note' }",
].join('\n');

/**
 * A GET path with no parameters that returns a note.
 *
 * @param path - the path.
 * @param operationId - its operation's ID.
 * @returns the path's spec lines, ending in a newline.
 */
const extraPath = (path: string, operationId: string): string =>
  `  ${path}:\n    get:\n      operationId: ${operationId}\n${noteResponse}\n`;

/**
 * A spec of the v2 services task 450 writes: a JSON body with a list of an inline enum, a query
 * string, path arguments, a DELETE and a multipart body. No header is written: the only pinned
 * header is a list of an open enum (450-E), and a list of a declared closed enum has no pin.
 */
const notesSpec = `openapi: 3.0.3
info: { title: Notes API, version: 1.0.0 }
paths:
  /notes:
    post:
      operationId: createNote
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [title]
              properties:
                title: { type: string }
                labels: { type: array, items: { type: string, enum: [red, blue] } }
${noteResponse}
    get:
      operationId: searchNotes
      parameters:
        - { name: limit, in: query, schema: { type: integer } }
${noteResponse}
  /notes/{note_id}:
    get:
      operationId: getNote
      parameters:
        - { name: note_id, in: path, required: true, schema: { type: string } }
${noteResponse}
    delete:
      operationId: deleteNote
      parameters:
        - { name: note_id, in: path, required: true, schema: { type: string } }
${noteResponse}
  /notes/upload:
    post:
      operationId: uploadNote
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [file]
              properties:
                file: { type: string, format: binary }
${noteResponse}
components:
  schemas:
    Note:
      type: object
      required: [id]
      properties:
        id: { type: string }
    Feature:
      type: string
      description: A feature.
      enum: [alpha, beta]
  securitySchemes:
    BearerAuth: { type: http, scheme: bearer }
security:
  - BearerAuth: []
`;

/** The notes spec's config: one resource with every method. */
const notesConfig = `organization: { name: noteco }
environments:
  production: https://api.notes.invalid
client_settings:
  opts:
    api_key: { type: string, read_env: NOTECO_API_KEY, auth: { security_scheme: BearerAuth } }
resources:
  notes:
    models:
      note: Note
      feature: Feature
    methods:
      create: post /notes
      search: get /notes
      retrieve: get /notes/{note_id}
      delete: delete /notes/{note_id}
      upload: post /notes/upload
targets:
  go: { package_name: noteco, options: { go_module_path_override: example.invalid/noteco-go, enable_v2: true } }
`;

/**
 * Builds the model of an inline spec and config.
 *
 * @param root - a scratch directory.
 * @param specYaml - the spec.
 * @param configYaml - the config.
 * @returns the model.
 */
async function buildInlineModel(
  root: string,
  specYaml: string,
  configYaml: string,
): Promise<ISdkModel> {
  const directory = mkdtempSync(join(root, 'fixture-'));
  writeFileSync(join(directory, 'openapi.yml'), specYaml);
  writeFileSync(join(directory, 'stainless.yml'), configYaml);
  return buildFixtureModel(directory, ['go']);
}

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

describe('the v2 services (M5b task 450)', () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-v2-services-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** The shapes `inspect` reports for the notes spec and config, each edited. */
  async function inspectNotes(
    editSpec: (spec: string) => string,
    editConfig: (config: string) => string = (config) => config,
  ): Promise<string[]> {
    const model = await buildInlineModel(root, editSpec(notesSpec), editConfig(notesConfig));
    return goWriter.inspect(model).shapes.map(({ description }) => description);
  }

  it(
    'writes the notes services as snapshotted; the SDK builds and sends each request as written',
    { timeout: goColdBuildTimeoutMs },
    async () => {
      requireGoModuleCache(repositoryRoot);
      const model = await buildInlineModel(root, notesSpec, notesConfig);
      const files = await goWriter.write(model, context);
      const directory = join(root, 'notes-v2');
      writeTree(directory, files);
      writeFileSync(
        join(directory, 'notes_test.go'),
        readFileSync(join(goTestsDirectory, 'notes_test.go'), 'utf8'),
      );

      expect(goWriter.inspect(model).shapes).toEqual([]);
      expect(files.find((file) => file.path === 'note.go')?.content).toMatchSnapshot('note.go');
      expect(await goWriter.write(model, context)).toEqual(files);
      expect(listUnformattedGoFiles(toolchain, directory)).toEqual([]);
      await expect(runGoOffline(directory, ['vet', './...'])).resolves.toBeTypeOf('string');
      await expect(runGoOffline(directory, ['test', '-count=1', '.'])).resolves.toBeTypeOf(
        'string',
      );
    },
  );

  it('refuses a list of a declared closed enum in a header and a JSON body, naming the shape', async () => {
    const reason =
      'a list of a declared closed enum (no pin in A@80df704 or H@8dd4897; the census found 0 of 116 closed enums as list elements)';
    const shapes = await inspectNotes(
      (spec) =>
        spec
          .replace(
            '                labels: {',
            "                features: { type: array, items: { $ref: '#/components/schemas/Feature' } }\n                labels: {",
          )
          .replace(
            '      operationId: createNote\n',
            `      operationId: createNote\n      parameters:\n${featureHeader}\n`,
          )
          .replace(
            '        - { name: limit, in: query, schema: { type: integer } }',
            [
              '        - { name: limit, in: query, schema: { type: integer } }',
              '        - { name: x-trace-id, in: header, schema: { type: string } }',
              featureHeader,
            ].join('\n'),
          )
          .replace(
            '  /notes/upload:\n',
            `  /notes/{note_id}/tag:\n    post:\n      operationId: tagNote\n      parameters:\n        - { name: note_id, in: path, required: true, schema: { type: string } }\n${featureHeader}\n${noteResponse}\n  /notes/upload:\n`,
          ),
      (config) =>
        config.replace(
          '      upload: post /notes/upload\n',
          '      upload: post /notes/upload\n      tag: post /notes/{note_id}/tag\n',
        ),
    );

    expect(shapes).toEqual([
      `method notes.create: header parameter x-feature, ${reason}`,
      `method notes.create: body parameter features, ${reason}`,
      'method notes.search: header parameter x-trace-id',
      `method notes.search: header parameter x-feature, ${reason}`,
      `method notes.tag: header parameter x-feature, ${reason}`,
    ]);
  });

  it.each([
    { resource: 'get', name: 'Get', source: 'the runtime' },
    { resource: 'execute', name: 'Execute', source: 'the runtime' },
    { resource: 'patch', name: 'Patch', source: 'the runtime' },
    { resource: 'options', name: 'Options', source: 'the client' },
  ])(
    "refuses a resource $resource whose client field clashes with Client's $name",
    async ({ resource, name, source }) => {
      const shapes = await inspectNotes(
        (spec) => spec.replace('components:\n', `${extraPath('/extra', 'listExtra')}components:\n`),
        (config) =>
          config.replace(
            'targets:\n',
            `  ${resource}:\n    methods:\n      list: get /extra\ntargets:\n`,
          ),
      );

      expect(shapes).toEqual([
        `the name ${name} in type Client, declared by ${source} and resource ${resource}`,
      ]);
    },
  );

  it("refuses a method options that clashes with its service's Options field", async () => {
    const shapes = await inspectNotes(
      (spec) =>
        spec.replace('components:\n', `${extraPath('/notes/options', 'noteOptions')}components:\n`),
      (config) =>
        config.replace(
          '      upload: post /notes/upload\n',
          '      upload: post /notes/upload\n      options: get /notes/options\n',
        ),
    );

    expect(shapes).toEqual([
      'the name Options in type NoteService, declared by resource notes and method notes.options',
    ]);
  });
});
