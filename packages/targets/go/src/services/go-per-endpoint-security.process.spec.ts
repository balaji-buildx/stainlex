import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { runGoOffline } from '../../test/go-process.js';
import { createGoModule } from '../go.module.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const goTestsDirectory = fileURLToPath(new URL('../../test/go-tests/', import.meta.url));
const toolchain = new ToolchainService(new EnvService());

/**
 * The response of one schema, by its name.
 *
 * @param schema - the schema's YAML, inline.
 * @returns the `responses` block, indented for an operation.
 */
const respond = (schema: string): string => `      responses:
        '200':
          description: The result.
          content:
            application/json:
              schema: ${schema}`;

/**
 * Three schemes on three placements. `getThing` is BearerAuth-only and declares a header (a list
 * of an open enum, the one header shape v2 writes) and a query parameter named like the other two
 * schemes' placements; `listThings` inherits the root
 * list, a pair of schemes and then the query key.
 */
const keysSpec = `openapi: 3.0.3
info: { title: Keys API, version: 1.0.0 }
paths:
  /things:
    get:
      operationId: listThings
${respond("{ type: array, items: { $ref: '#/components/schemas/Thing' } }")}
  /things/{thing_id}:
    get:
      operationId: getThing
      security:
        - BearerAuth: []
      parameters:
        - { name: thing_id, in: path, required: true, schema: { type: string } }
        - { name: X-Api-Key, in: header, schema: { type: array, items: { $ref: '#/components/schemas/KeyKind' } } }
        - { name: api_key, in: query, schema: { type: string } }
${respond("{ $ref: '#/components/schemas/Thing' }")}
components:
  schemas:
    Thing: { type: object, required: [id], properties: { id: { type: string } } }
    KeyKind:
      anyOf:
        - { type: string }
        - { type: string, enum: [primary, secondary], x-stainless-nominal: false }
  securitySchemes:
    ApiKeyAuth: { type: apiKey, in: header, name: X-Api-Key }
    BearerAuth: { type: http, scheme: bearer }
    QueryKey: { type: apiKey, in: query, name: api_key }
security:
  - ApiKeyAuth: []
    BearerAuth: []
  - QueryKey: []
`;

const keysConfig = `edition: 2026-01-30
organization: { name: keyco }
environments:
  production: https://api.keys.invalid
client_settings:
  opts:
    api_key: { type: string, nullable: true, auth: { security_scheme: ApiKeyAuth } }
    bearer_token: { type: string, nullable: true, auth: { security_scheme: BearerAuth } }
    query_key: { type: string, nullable: true, auth: { security_scheme: QueryKey } }
resources:
  things:
    models: { thing: Thing, key_kind: KeyKind }
    methods:
      list: get /things
      get: get /things/{thing_id}
targets:
  go: { package_name: keyco, options: { go_module_path_override: example.invalid/keyco-go, enable_v2: true } }
`;

/** An operation whose first alternative pairs a key with OAuth for `admin`, and whose second asks OAuth alone for other scopes. */
const scopesSpec = `openapi: 3.0.3
info: { title: Scopes API, version: 1.0.0 }
paths:
  /docs/{doc_id}:
    get:
      operationId: getDoc
      security:
        - KeyAuth: []
          OAuth: [admin]
        - OAuth: [write, read, write]
      parameters:
        - { name: doc_id, in: path, required: true, schema: { type: string } }
${respond("{ $ref: '#/components/schemas/Doc' }")}
components:
  schemas:
    Doc: { type: object, required: [id], properties: { id: { type: string } } }
  securitySchemes:
    KeyAuth: { type: apiKey, in: header, name: X-Key }
    OAuth:
      type: oauth2
      flows:
        clientCredentials:
          tokenUrl: https://auth.scopes.invalid/oauth/token
          scopes: { read: Read., write: Write., admin: Administer. }
security:
  - OAuth: [read]
`;

const scopesConfig = `edition: 2026-01-30
organization: { name: scopeco }
environments:
  production: https://api.scopes.invalid
client_settings:
  opts:
    api_key: { type: string, nullable: true, auth: { security_scheme: KeyAuth } }
    client_id: { type: string, nullable: true, auth: { security_scheme: OAuth, role: client_id } }
    client_secret: { type: string, nullable: true, auth: { security_scheme: OAuth, role: client_secret } }
resources:
  docs:
    models: { doc: Doc }
    methods:
      get: get /docs/{doc_id}
targets:
  go: { package_name: scopeco, options: { go_module_path_override: example.invalid/scopeco-go, enable_v2: true } }
`;

describe('Go per-endpoint security (M5c task 458-P fix round 1: B1 and I1)', () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-per-endpoint-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each([
    ['keys', keysSpec, keysConfig, 'per_endpoint_keys_test.go'],
    ['scopes', scopesSpec, scopesConfig, 'per_endpoint_scopes_test.go'],
  ])(
    'builds the %s SDK and passes its Go tests',
    { timeout: goColdBuildTimeoutMs },
    async (name, spec, config, testFile) => {
      requireGoModuleCache(repositoryRoot);
      const directory = mkdtempSync(join(root, `${name}-`));
      writeFileSync(join(directory, 'openapi.yml'), spec);
      writeFileSync(join(directory, 'stainless.yml'), config);
      const model = await buildFixtureModel(directory, ['go']);
      expect(goWriter.inspect(model).shapes).toEqual([]);
      const sdkDirectory = join(directory, 'sdk');
      for (const file of await goWriter.write(model, { generatorVersion: '0.0.0-test' })) {
        mkdirSync(dirname(join(sdkDirectory, file.path)), { recursive: true });
        writeFileSync(join(sdkDirectory, file.path), file.content);
      }
      writeFileSync(
        join(sdkDirectory, testFile),
        readFileSync(join(goTestsDirectory, testFile), 'utf8'),
      );

      expect(listUnformattedGoFiles(toolchain, sdkDirectory)).toEqual([]);
      await runGoOffline(sdkDirectory, ['vet', './...']);
      await runGoOffline(sdkDirectory, ['test', '-count=1', '.']);
    },
  );
});
