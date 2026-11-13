import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, type ISdkModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { type IOutputFile, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import { goColdBuildTimeoutMs } from '../../../../../test/support/go-build-limit.mjs';
import { listUnformattedGoFiles } from '../../../../../test/support/gofmt-check.mjs';
import { planGoSeed, requireGoModuleCache } from '../../../../../tools/seed-go-modules.mjs';
import { buildClientCoreModel, buildFixtureModel } from '../../test/fixture-model.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import { createGoModule } from '../go.module.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const context = { generatorVersion: '0.0.0-test' };
const toolchain = new ToolchainService(new EnvService());

/** The v1 type files the snapshots hold. */
const typeFilePaths = ['card.go', 'ping.go', 'shared/union.go'];

/**
 * A spec with every v1 type shape task 454 writes: a declared string enum (with a digit-leading
 * value, ON-50), a declared union of primitives used on both sides of the wire, inline enums, and
 * inline unions with a string, a bool and a model variant; object models' params forms (one used on
 * both sides, one request-only); `uuid` and `date-time` formats; and `id`/`token` leading their
 * field groups.
 */
const shapesSpec = `openapi: 3.0.3
info: { title: Shapes API, version: 1.0.0 }
paths:
  /cards:
    post:
      operationId: createCard
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name]
              properties:
                name: { type: string, description: The card's name. }
                kind: { type: string, enum: [virtual, physical], description: The kind of card. }
                shipping: { $ref: '#/components/schemas/ShippingMethod' }
                amount: { $ref: '#/components/schemas/Amount' }
                tags: { type: array, items: { type: string } }
                card_token: { type: string, format: uuid }
                expires_at: { type: string, format: date-time }
                address: { $ref: '#/components/schemas/Address' }
                provision: { $ref: '#/components/schemas/Provision' }
      responses:
        '200':
          description: The card.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Card' }
  /status:
    get:
      operationId: getStatus
      responses:
        '200':
          description: The status.
          content:
            application/json:
              schema: { type: string }
components:
  schemas:
    Status:
      type: string
      enum: [up, down]
    Card:
      type: object
      description: A payment card.
      required: [id, state, created_at]
      properties:
        id: { type: string }
        created_at: { type: string, format: date-time }
        token: { type: string, format: uuid }
        state: { type: string, enum: [OPEN, PAUSED, CLOSED], description: The card's state. }
        shipping: { $ref: '#/components/schemas/ShippingMethod' }
        amount: { $ref: '#/components/schemas/Amount' }
        payload:
          description: The provisioning payload.
          oneOf:
            - { type: string }
            - { $ref: '#/components/schemas/Provision' }
        toggle:
          oneOf:
            - { type: boolean }
            - { $ref: '#/components/schemas/Provision' }
        memo: { type: string, nullable: true }
        spend_limit: { type: integer }
    Provision:
      type: object
      properties:
        activation_data: { type: string }
    Address:
      type: object
      description: A postal address.
      required: [line1]
      properties:
        line1: { type: string }
        kind: { type: string, enum: [home, work] }
    ShippingMethod:
      type: string
      description: How the card is shipped.
      enum: [2_DAY, STANDARD, EXPEDITED]
    Amount:
      description: An amount, as a number or as a string.
      oneOf:
        - { type: string }
        - { type: integer }
        - { type: number }
  securitySchemes:
    BearerAuth: { type: http, scheme: bearer }
security:
  - BearerAuth: []
`;

/** The shapes spec's config, on v1 (no `enable_v2`). */
const shapesConfig = `organization: { name: shapeco }
environments:
  production: https://api.shapes.invalid
client_settings:
  opts:
    api_key: { type: string, read_env: SHAPECO_API_KEY, auth: { security_scheme: BearerAuth } }
resources:
  cards:
    models:
      { card: Card, provision: Provision, address: Address, shipping_method: ShippingMethod, amount: Amount }
    methods:
      create: post /cards
  pings:
    models: { status: Status }
    methods:
      get: get /status
targets:
  go: { package_name: shapeco, options: { go_module_path_override: example.invalid/shapeco-go } }
`;

/** A Go test, written beside the SDK, that decodes each union variant and encodes the params. */
const shapesGoTest = `package shapeco_test

import (
	"encoding/json"
	"testing"
	"time"

	"example.invalid/shapeco-go"
	"example.invalid/shapeco-go/shared"
)

func TestUnionsDecodeAndParamsEncode(t *testing.T) {
	var card shapeco.Card
	data := \`{"id":"c","state":"OPEN","created_at":"2026-01-02T03:04:05Z","payload":"p","toggle":{"activation_data":"a"},"amount":3}\`
	if err := json.Unmarshal([]byte(data), &card); err != nil {
		t.Fatal(err)
	}
	if card.Payload != shared.UnionString("p") {
		t.Fatalf("payload %#v", card.Payload)
	}
	if provision, ok := card.Toggle.(shapeco.Provision); !ok || provision.ActivationData != "a" {
		t.Fatalf("toggle %#v", card.Toggle)
	}
	if !card.CreatedAt.Equal(time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)) {
		t.Fatalf("created_at %v", card.CreatedAt)
	}
	if card.Amount != shared.UnionInt(3) || !card.State.IsKnown() || card.JSON.Memo.IsNull() != true {
		t.Fatalf("card %#v", card)
	}
	params := shapeco.CardNewParams{
		Name:     shapeco.F("n"),
		Shipping: shapeco.F(shapeco.ShippingMethod2Day),
		Amount:   shapeco.F[shapeco.AmountUnionParam](shared.UnionFloat(1.5)),
		Address: shapeco.F(shapeco.AddressParam{
			Line1: shapeco.F("1 Main St"),
			Kind:  shapeco.F(shapeco.AddressKindHome),
		}),
		CardToken: shapeco.F("0f8fad5b-d9cb-469f-a165-70867728950e"),
		ExpiresAt: shapeco.F(time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)),
	}
	encoded, err := json.Marshal(params)
	want := \`{"address":{"kind":"home","line1":"1 Main St"},"amount":1.5,"card_token":"0f8fad5b-d9cb-469f-a165-70867728950e","expires_at":"2026-01-02T03:04:05Z","name":"n","shipping":"2_DAY"}\`
	if err != nil || string(encoded) != want {
		t.Fatalf("params %s %v", encoded, err)
	}
}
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

/**
 * Runs a Go command in a directory against the seeded module cache, offline.
 *
 * @param directory - the module's root.
 * @param args - the `go` arguments.
 */
function runGoOffline(directory: string, args: readonly string[]): void {
  execFileSync(toolchain.resolve(ToolchainKind.go), args, {
    cwd: directory,
    env: new EnvService().resolveChildEnvironment(planGoSeed(repositoryRoot).offlineEnv),
    stdio: 'pipe',
  });
}

/**
 * Checks a written v1 SDK is gofmt-canonical, and vets and builds offline.
 *
 * @param directory - the SDK's root.
 */
function expectBuilds(directory: string): void {
  expect(listUnformattedGoFiles(toolchain, directory)).toEqual([]);
  expect(() => runGoOffline(directory, ['vet', './...'])).not.toThrow();
  expect(() => runGoOffline(directory, ['build', './...'])).not.toThrow();
}

describe('the v1 types and params (M5b task 454)', () => {
  const { yamlSourceService } = createSourcePositionsModule();
  const { modelNamingService } = createSdkModelModule(
    createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
    createConfigModule(yamlSourceService),
  );
  const { goWriter } = createGoModule(modelNamingService);
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-go-v1-types-'));
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it(
    'writes client-core under {enable_v2: false} as snapshotted, gofmt-canonical, vetted and built',
    { timeout: goColdBuildTimeoutMs },
    async () => {
      requireGoModuleCache(repositoryRoot);
      const model = await buildClientCoreModel(repositoryRoot, GoSurface.v1);
      const files = await goWriter.write(model, context);
      const directory = join(root, 'client-core-v1');
      writeTree(directory, files);

      expect(goWriter.inspect(model).shapes.map(({ description }) => description)).toEqual([
        'the Go v1 surface (set enable_v2: true for v2)',
      ]);
      expect(files.some(({ path }) => path === 'shared/union.go')).toBe(false);
      expect(files.find(({ path }) => path === 'card.go')?.content).toMatchSnapshot('card.go');
      expect(await goWriter.write(model, context)).toEqual(files);
      expectBuilds(directory);
      expect(() => runGoOffline(directory, ['test', '-count=1', './...'])).not.toThrow();
    },
  );

  it(
    'writes enums, unions and union params as snapshotted, and they decode and encode',
    { timeout: goColdBuildTimeoutMs },
    async () => {
      requireGoModuleCache(repositoryRoot);
      const model = await buildInlineModel(root, shapesSpec, shapesConfig);
      const files = await goWriter.write(model, context);
      const directory = join(root, 'shapes-v1');
      writeTree(directory, files);
      writeFileSync(join(directory, 'shapes_test.go'), shapesGoTest);

      expect(goWriter.inspect(model).shapes.map(({ description }) => description)).toEqual([
        'the Go v1 surface (set enable_v2: true for v2)',
      ]);
      for (const path of typeFilePaths) {
        expect(files.find((file) => file.path === path)?.content).toMatchSnapshot(path);
      }
      expect(await goWriter.write(model, context)).toEqual(files);
      expectBuilds(directory);
      expect(() => runGoOffline(directory, ['test', '-count=1', '.'])).not.toThrow();
    },
  );

  it('refuses each v1 type shape no pin shows, naming it', async () => {
    const refusedSpec = shapesSpec
      .replace(
        "            - { type: boolean }\n            - { $ref: '#/components/schemas/Provision' }",
        "            - { $ref: '#/components/schemas/Provision' }\n            - { type: object, properties: { a: { type: string } } }",
      )
      .replace('enum: [2_DAY, STANDARD, EXPEDITED]', 'enum: [5m, STANDARD]')
      .replace(
        '                tags: { type: array, items: { type: string } }',
        '                tags: { type: array, items: { type: string } }\n                born: { type: string, format: date }\n                either: { oneOf: [{ type: string }, { type: integer }] }\n                note: { type: string, nullable: true }',
      );
    const model = await buildInlineModel(root, refusedSpec, shapesConfig);

    expect(goWriter.inspect(model).shapes.map(({ description }) => description)).toEqual([
      'the Go v1 surface (set enable_v2: true for v2)',
      'method cards.create: body parameter shipping',
      'method cards.create: body parameter born',
      'method cards.create: body parameter either',
      'method cards.create: body parameter note',
      'model Card: property shipping',
      'model Card: property toggle',
      'model ShippingMethod: an enum v1 does not write: not a string enum, renamed or nominal, or a value with no observed Go name (ON-50)',
    ]);
  });
});
