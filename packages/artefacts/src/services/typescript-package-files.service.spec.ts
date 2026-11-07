import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type ISdkModel,
  type IWebhookUnwrapMethodModel,
  type IWebSocketMethodModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
  WebhookKeyEncoding,
} from '@stainlex/sdk-model';
import { FileHeaderService } from '@stainlex/target-typescript';
import { createDefaultEsmPreset } from 'ts-jest';
import { describe, expect, it } from 'vitest';

import { sdkDevDependencies } from '../constants/sdk-dev-dependencies.constant.js';
import { sdkJestConfig, sdkJestPresetExpansion } from '../constants/sdk-jest-config.constant.js';
import { sdkWebSocketDependencies } from '../constants/sdk-web-socket-dependencies.constant.js';
import { sdkWebhookDependencies } from '../constants/sdk-webhook-dependencies.constant.js';
import { MissingPackageNameException } from '../exceptions/missing-package-name.exception.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

interface IParsedPackageJson {
  name: string;
  version: string;
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, Record<string, boolean>>;
}

interface IParsedTsconfig {
  compilerOptions: Record<string, string | boolean | string[] | Record<string, string[]>>;
}

const rootPackageJsonPath = fileURLToPath(new URL('../../../../package.json', import.meta.url));

/** `@stainlex/conformance`'s package.json, which pins `ws` and `@types/ws` for the fixtures (D78, OD-23). */
const conformancePackageJsonPath = fileURLToPath(
  new URL('../../../conformance/package.json', import.meta.url),
);

/** A stand-in event type: the package files never read it. */
const eventType: TypeReference = {
  kind: TypeReferenceKind.primitive,
  primitive: PrimitiveKind.string,
  format: null,
  constraints: null,
  isNullable: false,
  isRecursionCut: false,
};

/** A realtime websocket method, written for every target unless `excludedTargets` says otherwise. */
const connectMethod: IWebSocketMethodModel = {
  name: 'connect',
  path: '/realtime',
  clientEvent: eventType,
  serverEvent: eventType,
  clientDiscriminator: 'type',
  serverDiscriminator: 'type',
  query: null,
  description: null,
  summary: null,
  excludedTargets: [],
  configKeyPath: 'resources.realtime.methods.connect',
  securityAlternatives: [],
};

/** A webhook-unwrap method; `key` decides whether it verifies. */
const unwrapMethod: IWebhookUnwrapMethodModel = {
  name: 'unwrap',
  event: eventType,
  discriminator: null,
  key: { optionName: 'webhook_secret', encoding: WebhookKeyEncoding.base64 },
  description: null,
  summary: null,
  deprecation: null,
  excludedTargets: [],
  configKeyPath: 'resources.webhooks.methods.unwrap',
  eventSpecPointers: ['/webhooks/cardCreated/post'],
};

const acmeFixture = await loadAcmeFixture();

/**
 * Writes and parses the package.json of a model.
 *
 * @param sdkModel - the SDK model.
 */
function parsePackageJson(sdkModel: ISdkModel): IParsedPackageJson {
  const packageJson = new TypeScriptPackageFilesService(new FileHeaderService())
    .build(sdkModel)
    .find(({ path }) => path === 'package.json')?.content;
  return JSON.parse(packageJson ?? '{}') as IParsedPackageJson;
}

describe('TypeScriptPackageFilesService', () => {
  const { model } = acmeFixture;
  const files = new TypeScriptPackageFilesService(new FileHeaderService()).build(model);

  /**
   * Finds one output file's content by path.
   *
   * @param path - the POSIX path to find.
   */
  function contentOf(path: string): string {
    const file = files.find((candidate) => candidate.path === path);
    if (file === undefined) {
      throw new Error(`${path} was not written`);
    }
    return file.content;
  }

  it('writes the package files in path order', () => {
    expect(files.map((file) => file.path)).toEqual([
      'jest.config.ts',
      'package.json',
      'scripts/mock',
      'scripts/test',
      'tsconfig.build.json',
      'tsconfig.json',
    ]);
  });

  it('package.json name is acme, version 0.1.0-alpha.1, and has no dependencies entries', () => {
    const packageJson = JSON.parse(contentOf('package.json')) as IParsedPackageJson;

    expect(packageJson.name).toBe('acme');
    expect(packageJson.version).toBe('0.1.0-alpha.1');
    expect(packageJson).not.toHaveProperty('dependencies');
    expect(packageJson).not.toHaveProperty('peerDependencies');
    expect(packageJson).not.toHaveProperty('optionalDependencies');
  });

  it('declares exactly the devDependency versions stainlex runs the SDK with', () => {
    const rootPackageJson = JSON.parse(
      readFileSync(rootPackageJsonPath, 'utf8'),
    ) as IParsedPackageJson;
    const packageJson = JSON.parse(contentOf('package.json')) as IParsedPackageJson;

    expect(Object.keys(packageJson.devDependencies)).toEqual(Object.keys(sdkDevDependencies));
    for (const [name, version] of Object.entries(packageJson.devDependencies)) {
      expect(rootPackageJson.devDependencies[name], name).toBe(version);
    }
  });

  describe('the ws peer (D23, MB-6)', () => {
    /**
     * Gives the acme model's first resource a websocket method.
     *
     * @param method - the method.
     * @param requiresWebSocketDependencies - `settings.require_websocket_dependencies`.
     */
    function withWebSocketMethod(
      method: IWebSocketMethodModel | null,
      requiresWebSocketDependencies: boolean,
    ): ISdkModel {
      const [first, ...rest] = model.resources;
      if (first === undefined) {
        throw new Error('the acme fixture has no resource');
      }
      return {
        ...model,
        client: { ...model.client, requiresWebSocketDependencies },
        resources: [{ ...first, webSocketMethod: method }, ...rest],
      };
    }

    it('an SDK with a websocket method declares ws as an optional peer and ws and @types/ws as devDependencies', () => {
      const packageJson = parsePackageJson(withWebSocketMethod(connectMethod, false));

      expect(packageJson.peerDependencies).toEqual({ ws: '^8.18.0' });
      expect(packageJson.peerDependenciesMeta).toEqual({ ws: { optional: true } });
      expect(packageJson.devDependencies).toEqual({
        ...sdkDevDependencies,
        '@types/ws': '8.18.2',
        ws: '8.22.0',
      });
      expect(packageJson).not.toHaveProperty('dependencies');
    });

    it('with require_websocket_dependencies ws is a non-optional peer', () => {
      const packageJson = parsePackageJson(withWebSocketMethod(connectMethod, true));

      expect(packageJson.peerDependencies).toEqual({ ws: '^8.18.0' });
      expect(packageJson).not.toHaveProperty('peerDependenciesMeta');
    });

    it('an SDK without websocket methods has no ws in package.json, even with require_websocket_dependencies', () => {
      const packageJson = parsePackageJson(withWebSocketMethod(null, true));

      expect(packageJson).not.toHaveProperty('peerDependencies');
      expect(packageJson).not.toHaveProperty('peerDependenciesMeta');
      expect(packageJson.devDependencies).toEqual(sdkDevDependencies);
    });

    it('a websocket method skipped for TypeScript adds no ws', () => {
      const packageJson = parsePackageJson(
        withWebSocketMethod({ ...connectMethod, excludedTargets: ['typescript'] }, false),
      );

      expect(packageJson).not.toHaveProperty('peerDependencies');
      expect(packageJson.devDependencies).toEqual(sdkDevDependencies);
    });

    it('pins ws and @types/ws exactly as @stainlex/conformance and the check toolchain do (OD-23, OD-28)', () => {
      for (const path of [conformancePackageJsonPath, rootPackageJsonPath]) {
        const installingPackageJson = JSON.parse(readFileSync(path, 'utf8')) as IParsedPackageJson;

        for (const [name, version] of Object.entries(sdkWebSocketDependencies)) {
          expect(installingPackageJson.devDependencies[name], `${name} in ${path}`).toBe(version);
        }
      }
    });

    it('the check tsconfig of a websocket SDK also finds the ws types (OD-28)', () => {
      const checkFiles = new TypeScriptPackageFilesService(
        new FileHeaderService(),
      ).buildCheckConfigFiles(withWebSocketMethod(connectMethod, false), {
        sdkPath: join(tmpdir(), 'acme sdk'),
        configDirectory: join(tmpdir(), 'acme check'),
        resolvePackageDirectory: (packageName) => join(tmpdir(), 'toolchain', packageName),
      });
      const tsconfig = checkFiles.find(({ path }) => path === 'tsconfig.json')?.content ?? '{}';

      expect(JSON.parse(tsconfig)).toMatchObject({
        compilerOptions: {
          typeRoots: [join(tmpdir(), 'toolchain', '@types')],
          types: ['jest', 'node', 'ws'],
        },
      });
    });
  });

  describe('the standardwebhooks dependency (F17, F21)', () => {
    /**
     * Gives the acme model's first resource some webhook-unwrap methods.
     *
     * @param methods - the methods.
     */
    function withWebhookMethods(methods: readonly IWebhookUnwrapMethodModel[]): ISdkModel {
      const [first, ...rest] = model.resources;
      if (first === undefined) {
        throw new Error('the acme fixture has no resource');
      }
      return { ...model, resources: [{ ...first, webhookUnwrapMethods: methods }, ...rest] };
    }

    /**
     * Writes the package.json of an SDK whose first resource, which holds the methods, TypeScript
     * leaves out.
     *
     * @param methods - the resource's webhook-unwrap methods.
     */
    function withExcludedResource(
      methods: readonly IWebhookUnwrapMethodModel[],
    ): IParsedPackageJson {
      const sdkModel = withWebhookMethods(methods);
      const [first, ...rest] = sdkModel.resources;
      if (first === undefined) {
        throw new Error('the acme fixture has no resource');
      }
      return parsePackageJson({
        ...sdkModel,
        resources: [{ ...first, excludedTargets: ['typescript'] }, ...rest],
      });
    }

    it('an SDK without a verified method has no dependencies', () => {
      const unverified = parsePackageJson(withWebhookMethods([{ ...unwrapMethod, key: null }]));
      const skipped = parsePackageJson(
        withWebhookMethods([{ ...unwrapMethod, excludedTargets: ['typescript'] }]),
      );

      expect(unverified).not.toHaveProperty('dependencies');
      expect(skipped).not.toHaveProperty('dependencies');
      expect(withExcludedResource([unwrapMethod])).not.toHaveProperty('dependencies');
      expect(
        new TypeScriptPackageFilesService(new FileHeaderService()).build(withWebhookMethods([])),
      ).toEqual(files);
    });

    it("with one, dependencies is {standardwebhooks: '^1.0.0'}, before devDependencies", () => {
      const packageJson = parsePackageJson(withWebhookMethods([unwrapMethod]));

      expect(packageJson.dependencies).toEqual({ standardwebhooks: '^1.0.0' });
      expect(packageJson.devDependencies).toEqual(sdkDevDependencies);
      expect(Object.keys(packageJson).indexOf('dependencies')).toBe(
        Object.keys(packageJson).indexOf('devDependencies') - 1,
      );
    });

    it('the exact pins @stainlex/conformance and the check toolchain install satisfy the range (OD-23, OD-28)', () => {
      for (const path of [conformancePackageJsonPath, rootPackageJsonPath]) {
        const installingPackageJson = JSON.parse(readFileSync(path, 'utf8')) as IParsedPackageJson;

        for (const [name, range] of Object.entries(sdkWebhookDependencies)) {
          const [major] = range.replace('^', '').split('.');
          expect(installingPackageJson.devDependencies[name], `${name} in ${path}`).toBe('1.1.1');
          expect(installingPackageJson.devDependencies[name]?.split('.')[0]).toBe(major);
        }
      }
    });

    it('the check configs map standardwebhooks to the toolchain for tsc and Jest', () => {
      const sdkPath = join(tmpdir(), 'acme sdk');
      const toolchain = join(tmpdir(), 'toolchain');
      const checkFiles = new TypeScriptPackageFilesService(
        new FileHeaderService(),
      ).buildCheckConfigFiles(withWebhookMethods([unwrapMethod]), {
        sdkPath,
        configDirectory: join(tmpdir(), 'acme check'),
        resolvePackageDirectory: (packageName) => join(toolchain, packageName),
      });
      const readCheckFile = (path: string): IParsedTsconfig =>
        JSON.parse(
          checkFiles.find((file) => file.path === path)?.content ?? '{}',
        ) as IParsedTsconfig;

      expect(readCheckFile('tsconfig.json')).toMatchObject({
        compilerOptions: {
          paths: {
            'acme/*': [`${join(sdkPath, 'src')}/*`],
            acme: [`${join(sdkPath, 'src')}/index.ts`],
            standardwebhooks: [join(toolchain, 'standardwebhooks')],
          },
        },
      });
      expect(readCheckFile('jest.config.json')).toMatchObject({
        moduleNameMapper: { '^standardwebhooks$': join(toolchain, 'standardwebhooks') },
      });
    });
  });

  it('runs the test scripts through bash, because the file writer cannot set an executable bit', () => {
    const { scripts } = JSON.parse(contentOf('package.json')) as IParsedPackageJson;

    expect(scripts.test).toBe('bash ./scripts/test');
    expect(scripts.mock).toBe('bash ./scripts/mock');
    expect(scripts.lint).toBe('tsc --noEmit -p tsconfig.json');
  });

  it('tsconfig.json suits the writer output: not ES5, no isolatedModules, no verbatimModuleSyntax', () => {
    const { compilerOptions } = JSON.parse(contentOf('tsconfig.json')) as IParsedTsconfig;

    expect(compilerOptions.target).toBe('es2020');
    expect(compilerOptions.isolatedModules).toBe(false);
    expect(compilerOptions).not.toHaveProperty('verbatimModuleSyntax');
    expect(compilerOptions).not.toHaveProperty('types');
    expect(compilerOptions.paths).toEqual({ 'acme/*': ['./src/*'], acme: ['./src/index.ts'] });
  });

  it('jest.config.ts maps the package name to src and ignores scripts', () => {
    const jestConfig = contentOf('jest.config.ts');

    expect(jestConfig).toContain("'^acme$': '<rootDir>/src/index.ts'");
    expect(jestConfig).toContain("'^acme/(.*)$': '<rootDir>/src/$1'");
    expect(jestConfig).toContain("preset: 'ts-jest/presets/default-esm'");
    expect(jestConfig).toContain("'<rootDir>/scripts/'");
  });

  it('jest.config.ts escapes a scoped, dotted package name in its module mapper', () => {
    const scopedModel = {
      ...model,
      targetPackages: [{ target: 'typescript', packageName: '@acme/sdk.node' }],
    };
    const scopedFiles = new TypeScriptPackageFilesService(new FileHeaderService()).build(
      scopedModel,
    );
    const jestConfig = scopedFiles.find((file) => file.path === 'jest.config.ts')?.content;

    expect(jestConfig).toContain("'^@acme/sdk\\\\.node$': '<rootDir>/src/index.ts'");
  });

  it('scripts/test skips the mock when TEST_API_BASE_URL is set and scripts/mock serves Prism on 127.0.0.1:4010', () => {
    const testScript = contentOf('scripts/test');
    const mockScript = contentOf('scripts/mock');

    expect(testScript).toContain('is_overriding_api_base_url');
    expect(testScript).toContain('[ -n "$TEST_API_BASE_URL" ]');
    expect(testScript).toContain('./node_modules/.bin/jest "$@"');
    expect(mockScript).toContain('HOST="127.0.0.1"');
    expect(mockScript).toContain('PORT="4010"');
  });

  it('scripts/mock serves the bundled scripts/mock-spec.json by default and never fetches anything', () => {
    const mockScript = contentOf('scripts/mock');

    expect(mockScript).toContain('SPEC="scripts/mock-spec.json"');
    expect(mockScript).toContain("require.resolve('@stoplight/prism-cli/dist/index.js')");
    expect(mockScript).not.toMatch(/npm exec|npx|openapi_spec_url|curl|http:\/\/(?!127\.0\.0\.1)/);
    expect(sdkDevDependencies['@stoplight/prism-cli']).toBe('5.16.0');
  });

  it('scripts/mock starts Prism with node and records its PID, so scripts/test can stop exactly that process', () => {
    const mockScript = contentOf('scripts/mock');

    expect(mockScript).toContain('node "$PRISM_BIN" mock "$SPEC"');
    expect(mockScript).toContain('echo $! > "$PID_FILE"');
    // One process whatever NODE_ENV says, so the recorded PID is the one holding the port.
    expect(mockScript.match(/ --multiprocess=false/g)).toHaveLength(2);
    expect(mockScript).toContain('kill -0');
  });

  it('scripts/test stops the mock by the recorded PID and does not need lsof', () => {
    const testScript = contentOf('scripts/test');

    expect(testScript).toContain('kill "$(cat .prism.pid)"');
    expect(testScript).toContain('trap stop_mock EXIT');
    expect(testScript).not.toContain('lsof');
  });

  it('writes the scripts as LF bash with no template placeholder left in them', () => {
    for (const path of ['scripts/test', 'scripts/mock']) {
      const script = contentOf(path);

      expect(script.startsWith('#!/usr/bin/env bash\n')).toBe(true);
      expect(script).not.toContain('\r');
      expect(script).not.toContain('undefined');
    }
  });

  describe('buildCheckConfigFiles', () => {
    const sdkPath = join(tmpdir(), 'acme sdk');
    const configDirectory = join(tmpdir(), 'acme check');
    const installed = new Map([
      ['ts-jest', join(tmpdir(), 'toolchain', 'ts-jest')],
      ['@types/jest', join(tmpdir(), 'toolchain', '@types', 'jest')],
      ['@types/node', join(tmpdir(), 'toolchain', '@types', 'node')],
    ]);
    const checkFiles = new TypeScriptPackageFilesService(
      new FileHeaderService(),
    ).buildCheckConfigFiles(model, {
      sdkPath,
      configDirectory,
      resolvePackageDirectory: (packageName) => installed.get(packageName) ?? '',
    });

    /**
     * Parses one check config file.
     *
     * @param path - the file's path in the config directory.
     */
    function parseCheckFile(path: string): unknown {
      const content = checkFiles.find((candidate) => candidate.path === path)?.content ?? '{}';
      return JSON.parse(content);
    }

    it('writes jest.config.json and tsconfig.json, names Jest and tsc find on their own', () => {
      expect(checkFiles.map((file) => file.path)).toEqual(['jest.config.json', 'tsconfig.json']);
    });

    it("extends the SDK's tsconfig and adds only where its @types devDependencies live", () => {
      expect(parseCheckFile('tsconfig.json')).toEqual({
        extends: join(sdkPath, 'tsconfig.json'),
        compilerOptions: {
          typeRoots: [join(tmpdir(), 'toolchain', '@types')],
          types: ['jest', 'node'],
        },
      });
    });

    it("is the SDK's Jest config with its preset written out and ts-jest found by path", () => {
      expect(parseCheckFile('jest.config.json')).toEqual({
        rootDir: sdkPath,
        testEnvironment: 'node',
        extensionsToTreatAsEsm: ['.ts', '.tsx', '.mts'],
        transform: {
          '^.+\\.m?tsx?$': [
            installed.get('ts-jest'),
            { useESM: true, tsconfig: join(configDirectory, 'tsconfig.json') },
          ],
        },
        moduleNameMapper: {
          '^acme$': '<rootDir>/src/index.ts',
          '^acme/(.*)$': '<rootDir>/src/$1',
        },
        modulePathIgnorePatterns: ['<rootDir>/dist/'],
        testPathIgnorePatterns: ['/node_modules/', '<rootDir>/scripts/'],
      });
    });

    it("writes out exactly what ts-jest's default ESM preset holds", () => {
      const preset = createDefaultEsmPreset();

      expect(preset.extensionsToTreatAsEsm).toEqual(sdkJestPresetExpansion.extensionsToTreatAsEsm);
      expect(preset.transform).toEqual({
        [sdkJestPresetExpansion.transformPattern]: [
          'ts-jest',
          sdkJestPresetExpansion.transformOptions,
        ],
      });
      expect(contentOf('jest.config.ts')).toContain(`preset: '${sdkJestConfig.preset}'`);
    });
  });

  it('fails clearly when the SDK model names no package for the typescript target', () => {
    const nameless = { ...model, targetPackages: [] };

    expect(() =>
      new TypeScriptPackageFilesService(new FileHeaderService()).build(nameless),
    ).toThrow(MissingPackageNameException);
  });
});
