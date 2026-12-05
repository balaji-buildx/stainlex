import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import { runGoOffline } from '../../test/go-process.js';
import { createGoModule } from '../go.module.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const toolchain = new ToolchainService(new EnvService());
const context = { generatorVersion: '0.0.0-test' };

/**
 * A spec with OneBusAway's `$shared` envelope (onebusaway-c42d3d0a-openapi.yml:1385-1401): `GET
 * /report.json` answers with the shared `ResponseWrapper` itself, as O's report-problem methods do
 * (O:reportproblemwithstop.go:40@f279718).
 */
const sharedSpec = `openapi: 3.0.3
info: { title: Transit API, version: 1.0.0 }
paths:
  /report.json:
    get:
      operationId: report
      responses:
        '200':
          description: The envelope.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/ResponseWrapper' }
components:
  schemas:
    ResponseWrapper:
      type: object
      required: [code, text]
      properties:
        code: { type: integer }
        text: { type: string }
`;

/** The config on v1, with the envelope a `$shared` model. */
const sharedConfig = `organization: { name: transitco }
environments:
  production: https://api.transit.invalid
resources:
  report:
    methods:
      retrieve: get /report.json
  $shared:
    models:
      response_wrapper: ResponseWrapper
targets:
  go: { package_name: transitco, options: { go_module_path_override: example.invalid/transitco-go } }
`;

/** The SDK's Go test: the method decodes the shared envelope, reached through the root alias too. */
const sharedGoTest = `package transitco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.invalid/transitco-go"
	"example.invalid/transitco-go/option"
)

func TestSharedEnvelope(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(\`{"code":200,"text":"OK"}\`))
	}))
	defer server.Close()
	client := transitco.NewClient(option.WithBaseURL(server.URL+"/"), option.WithMaxRetries(0))
	var res *transitco.ResponseWrapper
	res, err := client.Report.Get(context.Background())
	if err != nil || res.Code != 200 || res.Text != "OK" || res.JSON.Code.Raw() != "200" {
		t.Fatalf("report %#v %v", res, err)
	}
}
`;

/**
 * Writes files under a directory.
 *
 * @param directory - the root.
 * @param files - the files.
 */
function writeTree(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    mkdirSync(dirname(join(directory, file.path)), { recursive: true });
    writeFileSync(join(directory, file.path), file.content);
  }
}

describe("OneBusAway's v1 responses on the Go v1 surface (M7 task 636 B3-v1, GO2)", () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-v1-responses-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Builds the model of a spec and config.
   *
   * @param specYaml - the spec.
   * @param configYaml - the config.
   * @returns the model.
   */
  async function buildModel(specYaml: string, configYaml: string): Promise<ISdkModel> {
    const directory = mkdtempSync(join(root, 'fixture-'));
    writeFileSync(join(directory, 'openapi.yml'), specYaml);
    writeFileSync(join(directory, 'stainless.yml'), configYaml);
    return buildFixtureModel(directory, ['go']);
  }

  /**
   * Writes an SDK with a Go test beside it, gofmt-checks it, vets it and runs the test offline.
   *
   * @param model - the SDK model.
   * @param name - the SDK's directory name.
   * @param goTest - the Go test.
   * @returns the written files.
   */
  async function writeAndRun(
    model: ISdkModel,
    name: string,
    goTest: string,
  ): Promise<readonly IOutputFile[]> {
    expect(goWriter.inspect(model).shapes.map(({ description }) => description)).toEqual([]);
    const files = await goWriter.write(model, context);
    const directory = join(root, name);
    writeTree(directory, files);
    writeFileSync(join(directory, 'response_test.go'), goTest);
    expect(listUnformattedGoFiles(toolchain, directory)).toEqual([]);
    await expect(runGoOffline(directory, ['vet', './...'])).resolves.toBeTypeOf('string');
    await expect(runGoOffline(directory, ['test', '-count=1', '.'])).resolves.toBeTypeOf('string');
    return files;
  }

  it(
    'GO2: writes the $shared models in shared/shared.go on v1, aliased in aliases.go, as O places them',
    { timeout: goColdBuildTimeoutMs },
    async () => {
      requireGoModuleCache(repositoryRoot);
      const model = await buildModel(sharedSpec, sharedConfig);

      const files = await writeAndRun(model, 'shared', sharedGoTest);

      const source = (path: string): string =>
        files.find((file) => file.path === path)?.content ?? '';
      expect(source('shared/shared.go')).toContain(
        'package shared\n\nimport (\n\t"example.invalid/transitco-go/internal/apijson"\n)\n\ntype ResponseWrapper struct {\n',
      );
      expect(source('shared/shared.go')).toContain(
        '// responseWrapperJSON contains the JSON metadata for the struct [ResponseWrapper]\n',
      );
      expect(source('aliases.go')).toContain(
        'type Error = apierror.Error\n\n// This is an alias to an internal type.\ntype ResponseWrapper = shared.ResponseWrapper\n',
      );
      expect(source('report.go')).toContain('(res *shared.ResponseWrapper, err error) {');
    },
  );
});
