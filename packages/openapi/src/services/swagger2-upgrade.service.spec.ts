import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  type IDiagnostic,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { createOpenapiModule } from '../openapi.module.js';
import { NodeRemoteDocumentFetcher } from './node.remote-document-fetcher.js';

const { specLoaderService } = createOpenapiModule(
  createSourcePositionsModule().yamlSourceService,
  new NodeRemoteDocumentFetcher(null),
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-swagger2-'));
const petstorePath = fileURLToPath(
  new URL('../../../../test/fixtures/openapi/petstore-swagger2/swagger.json', import.meta.url),
);

interface ILoadOutcome {
  spec: ISpecDocument | null;
  diagnostics: readonly IDiagnostic[];
  stopped: PipelineStoppedException | null;
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Loads a spec the way `stainlex generate` does and returns it with what the load recorded, or the
 * fatal that stopped it.
 */
async function load(path: string): Promise<ILoadOutcome> {
  const collector = new DiagnosticCollector(diagnosticCatalogue);
  try {
    const spec = await specLoaderService.load(
      {
        specPaths: [path],
        allowRemoteRefs: false,
        readPaths: [],
        transforms: [],
        configPositions: null,
      },
      collector,
    );
    return { spec, diagnostics: collector.list(), stopped: null };
  } catch (error) {
    if (error instanceof PipelineStoppedException) {
      return { spec: null, diagnostics: collector.list(), stopped: error };
    }
    throw error;
  }
}

/**
 * Writes a spec to a new file in the temporary directory.
 *
 * @param fileName - the file to create.
 * @param text - its contents.
 * @returns its path.
 */
function writeText(fileName: string, text: string): string {
  const path = join(temporaryDirectory, fileName);
  writeFileSync(path, text);
  return path;
}

describe('Swagger 2 upgrade', () => {
  it('upgrading twice gives byte-identical JSON', async () => {
    const first = await load(petstorePath);
    const second = await load(petstorePath);

    expect(first.spec).not.toBeNull();
    expect(JSON.stringify(first.spec?.bundledDocument)).toBe(
      JSON.stringify(second.spec?.bundledDocument),
    );
  });

  it('raises exactly one OAS/Swagger2Upgraded note at the swagger field and reads it as 3.0', async () => {
    const { spec, diagnostics } = await load(petstorePath);

    const upgraded = diagnostics.filter(({ code }) => code === 'OAS/Swagger2Upgraded');
    expect(diagnostics).toHaveLength(1);
    expect(upgraded).toHaveLength(1);
    expect(upgraded[0]?.severity).toBe('note');
    expect(upgraded[0]?.location.spec).toMatchObject({ line: 2, jsonPointer: '/swagger' });
    expect(spec?.openapiVersion).toBe('3.0');
    expect(spec?.bundledDocument.openapi).toMatch(/^3\.0\./);
  });

  it('a diagnostic on #/components/schemas/Pet points at #/definitions/Pet in swagger.json', async () => {
    const { spec } = await load(petstorePath);

    expect(spec?.positions.positionOf('/components/schemas/Pet')).toMatchObject({
      file: petstorePath.replaceAll('\\', '/'),
      line: 907,
      jsonPointer: '/definitions/Pet',
    });
    expect(spec?.positions.positionOf('/components/securitySchemes/petstore_auth')).toMatchObject({
      jsonPointer: '/securityDefinitions/petstore_auth',
    });
    expect(spec?.positions.positionOf('/paths/~1pet~1{petId}/get')).toMatchObject({
      jsonPointer: '/paths/~1pet~1{petId}/get',
    });
  });

  it('maps a request body schema to its body parameter and keeps parameters aligned', async () => {
    const path = writeText(
      'body-first.json',
      JSON.stringify(
        {
          swagger: '2.0',
          info: { title: 'T', version: '1' },
          paths: {
            '/things': {
              post: {
                consumes: ['application/json'],
                produces: ['application/json'],
                parameters: [
                  { in: 'body', name: 'thing', required: true, schema: { type: 'string' } },
                  { in: 'query', name: 'dry', type: 'boolean' },
                ],
                responses: { '200': { description: 'ok', schema: { type: 'string' } } },
              },
            },
          },
        },
        null,
        2,
      ),
    );
    const { spec } = await load(path);

    expect(
      spec?.positions.positionOf(
        '/paths/~1things/post/requestBody/content/application~1json/schema',
      ),
    ).toMatchObject({ jsonPointer: '/paths/~1things/post/parameters/0/schema' });
    expect(spec?.positions.positionOf('/paths/~1things/post/parameters/0')).toMatchObject({
      jsonPointer: '/paths/~1things/post/parameters/1',
    });
    expect(
      spec?.positions.positionOf(
        '/paths/~1things/post/responses/200/content/application~1json/schema',
      ),
    ).toMatchObject({ jsonPointer: '/paths/~1things/post/responses/200/schema' });
  });

  it('bundles a relative-file reference after the upgrade and locates the placed component in its file', async () => {
    const petPath = writeText(
      'pet.json',
      JSON.stringify({ type: 'object', properties: { name: { type: 'string' } } }, null, 2),
    );
    const rootPath = writeText(
      'swagger-with-file-ref.json',
      JSON.stringify(
        {
          swagger: '2.0',
          info: { title: 'T', version: '1' },
          paths: {
            '/pets': {
              get: {
                produces: ['application/json'],
                responses: { '200': { description: 'ok', schema: { $ref: './pet.json' } } },
              },
            },
          },
        },
        null,
        2,
      ),
    );
    const { spec, diagnostics } = await load(rootPath);

    expect(diagnostics.map(({ code }) => code)).toEqual(['OAS/Swagger2Upgraded']);
    expect(spec?.sourceFiles.map(({ path }) => path)).toEqual([rootPath, petPath]);
    expect(spec?.positions.positionOf('/components/schemas/pet')).toMatchObject({
      file: petPath.replaceAll('\\', '/'),
      line: 2,
      jsonPointer: '',
    });
    expect(spec?.positions.positionOf('/components/schemas/pet/properties/name')).toMatchObject({
      file: petPath.replaceAll('\\', '/'),
      line: 4,
      jsonPointer: '/properties/name',
    });
    expect(
      spec?.positions.positionOf(
        '/paths/~1pets/get/responses/200/content/application~1json/schema',
      ),
    ).toMatchObject({ jsonPointer: '/paths/~1pets/get/responses/200/schema' });
  });

  it('swaggerVersion 1.2 is OpenAPISpecFatalError', async () => {
    const { diagnostics, stopped } = await load(
      writeText('swagger12.json', JSON.stringify({ swaggerVersion: '1.2', apis: [] })),
    );

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.code).toBe('OpenAPISpecFatalError');
    expect(diagnostics[0]?.severity).toBe('fatal');
    expect(diagnostics[0]?.message).toContain('Swagger 1');
  });

  it('a document with neither an openapi nor a swagger key is OpenAPISpecFatalError', async () => {
    const { diagnostics, stopped } = await load(
      writeText('neither.json', JSON.stringify({ info: { title: 'T', version: '1' } })),
    );

    expect(stopped).toBeInstanceOf(PipelineStoppedException);
    expect(diagnostics[0]?.code).toBe('OpenAPISpecFatalError');
    expect(diagnostics[0]?.message).toContain('neither');
  });
});
