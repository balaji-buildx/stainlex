import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { NpmRegistryPublisher } from '../../packages/release/src/services/npm.registry-publisher.js';
import { PypiRegistryPublisher } from '../../packages/release/src/services/pypi.registry-publisher.js';
import { ReleaseDoctorService } from '../../packages/release/src/services/release-doctor.service.js';
import { runReleaseDoctorScript } from '../../packages/release/src/services/release-doctor-script.spec-support.js';
import { buildInlineSdkModel } from '../../packages/sdk-model/src/services/sdk-model-build.spec-support.js';
import { startFakeNpmRegistry } from '../support/fake-npm-registry.mts';
import type {
  IFakeNpmPackument,
  IFakeNpmRegistry,
} from '../support/interfaces/i-registry-fakes.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from '../support/scripted-github-api.mjs';
import { repositoryRoot, resolveSuiteScratchRoot, runTool, testTimeoutMs } from './e2e-support.js';
import {
  buildAcmeSdk,
  createReleaseRepository,
  publishRelease,
  runPublishScriptAgainstFake,
} from './m6-f39-publishing-support.js';

/**
 * F39 acceptance 1-5 end to end (M6 task 584). Each criterion runs the built CLI or the generated files
 * against the local fakes only: no network and no real publish.
 *
 * - 1, 4 and 5 build the acme fixture with the CLI and read the files it writes. The TypeScript output is
 *   the only one `build` writes today, so the PyPI side (2, and its files in 5) comes from the publishers
 *   run over a reference config's SDK model.
 * - 3 runs the generated `bin/publish-npm` with the real npm CLI against the fake npm registry (task 583).
 * - 4 publishes the release through the scripted GitHub API (task 567).
 *
 * UNCONFIRMED, and so not asserted here: that npmjs.org or PyPI behave as their fakes do, and the OIDC
 * token exchange itself. The fake npm registry's routes are the ones spike 554 observed against npm
 * 11.19.1, the script's dist-tag rule is the one observed in `hy-ts bin/publish-npm` (F39, release
 * workflow observed §5.4), and PyPI by OIDC is unobserved in any pinned SDK (§8).
 */
const scratchRoot = resolveSuiteScratchRoot('m6-f39-publishing');
const hostedCheckerPath = join(repositoryRoot, 'tools/check-no-hosted-stainless.mjs');
const publishNpmPath = 'bin/publish-npm';
const publishNpmWorkflowPath = '.github/workflows/publish-npm.yml';
const doctorScriptPath = 'bin/check-release-environment';
const doctorWorkflowPath = '.github/workflows/release-doctor.yml';
const packageName = '@acme/sdk';

/** The PyPI reference config: the TypeScript package to npm by token and the Python package to PyPI by token. */
const pypiReferenceConfig = [
  'organization: { name: acme }',
  'environments: { production: https://api.acme.example }',
  'targets:',
  '  typescript: { package_name: acme, publish: { npm: { auth_method: oidc } } }',
  '  python:',
  '    package_name: acme',
  '    options: { use_uv: true }',
  '    publish: { pypi: true }',
  'resources:',
  '  cards:',
  '    methods:',
  '      list: get /cards',
  '',
].join('\n');
const pypiReferenceSpec = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '',
].join('\n');

/** Writes `files` below `root`, as a build writes them. */
function writeFiles(root: string, files: readonly IOutputFile[]): void {
  for (const { path, content } of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

describe('F39 acceptance, end to end (M6 task 584)', () => {
  let oidcSdk = '';
  let tokenSdk = '';
  let publishOffSdk = '';
  let pypiSdk = '';
  let pypiDoctorScript = '';

  beforeAll(async () => {
    rmSync(scratchRoot, { recursive: true, force: true });
    mkdirSync(scratchRoot, { recursive: true });
    oidcSdk = await buildAcmeSdk(scratchRoot, 'oidc', '{ npm: { auth_method: oidc } }', null);
    tokenSdk = await buildAcmeSdk(scratchRoot, 'token', '{ npm: true }', null);
    publishOffSdk = await buildAcmeSdk(
      scratchRoot,
      'publish-off',
      '{ npm: true }',
      '{ publish_packages: false }',
    );
    const { model } = await buildInlineSdkModel(pypiReferenceSpec, pypiReferenceConfig, [
      'typescript',
      'python',
    ]);
    const publishers = [new PypiRegistryPublisher()];
    const publishFiles = publishers.flatMap((publisher) => publisher.listFiles(model));
    const doctorFiles = new ReleaseDoctorService().listFiles(model, publishers, publishFiles);
    pypiSdk = join(scratchRoot, 'pypi-reference');
    writeFiles(pypiSdk, [...publishFiles, ...doctorFiles]);
    pypiDoctorScript = doctorFiles.find(({ path }) => path === doctorScriptPath)?.content ?? '';
    expect(new NpmRegistryPublisher().listDoctorChecks(model)).toEqual([]);
  }, testTimeoutMs);

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it(
    'f39-acceptance-1: OIDC npm requests id-token: write, uses no NPM_TOKEN, and the doctor has no npm check',
    () => {
      const workflowText = readFileSync(join(oidcSdk, publishNpmWorkflowPath), 'utf8');

      expect(parse(workflowText)).toMatchObject({
        jobs: { publish: { permissions: { contents: 'read', 'id-token': 'write' } } },
      });
      expect(workflowText).not.toContain('NPM_TOKEN');
      expect(readFileSync(join(oidcSdk, doctorWorkflowPath), 'utf8')).not.toContain('NPM_TOKEN');
      expect(readFileSync(join(oidcSdk, doctorScriptPath), 'utf8')).not.toContain('NPM_TOKEN');
    },
    testTimeoutMs,
  );

  it(
    'f39-acceptance-2: the doctor fails naming PYPI_TOKEN when it is unset (PyPI reference config)',
    () => {
      const { run } = runReleaseDoctorScript(pypiDoctorScript, {});

      expect(run.status).toBe(1);
      expect(run.stdout).toContain('PYPI_TOKEN');
    },
    testTimeoutMs,
  );

  describe('f39-acceptance-3: bin/publish-npm against the fake npm registry', () => {
    let registry: IFakeNpmRegistry;

    beforeAll(async () => {
      registry = await startFakeNpmRegistry();
    });

    afterAll(async () => {
      await registry.stop();
    });

    it(
      'tags beta while a stable version exists, then latest for the stable release',
      async () => {
        const script = readFileSync(join(tokenSdk, publishNpmPath), 'utf8');
        const distTags = (): IFakeNpmPackument['dist-tags'] | undefined =>
          registry.readPackument(packageName)?.['dist-tags'];

        const stable = await runPublishScriptAgainstFake(script, '1.1.0', registry);
        expect(stable.exitCode, stable.output).toBe(0);
        expect(distTags()).toEqual({ latest: '1.1.0' });

        const beta = await runPublishScriptAgainstFake(script, '1.2.0-beta.1', registry);
        expect(beta.exitCode, beta.output).toBe(0);
        expect(distTags()).toEqual({ latest: '1.1.0', beta: '1.2.0-beta.1' });

        const release = await runPublishScriptAgainstFake(script, '1.2.0', registry);
        expect(release.exitCode, release.output).toBe(0);
        expect(distTags()).toEqual({ latest: '1.2.0', beta: '1.2.0-beta.1' });
      },
      testTimeoutMs,
    );
  });

  describe('f39-acceptance-4: publish_packages: false', () => {
    let api: IScriptedGithubApi;

    beforeAll(async () => {
      api = await startScriptedGithubApi();
    });

    afterAll(async () => {
      await api.stop();
    });

    it(
      'gives a release on the scripted API and no publish job',
      async () => {
        const repository = createReleaseRepository(join(scratchRoot, 'release'));

        const outcome = await publishRelease(repository, api);

        expect(outcome).toMatchObject({ tag: 'v1.0.0', isTagPushed: true, isReleaseCreated: true });
        expect(api.listReleases('o', 'r').map(({ tag_name: tag }) => tag)).toEqual(['v1.0.0']);
        for (const absent of [publishNpmWorkflowPath, publishNpmPath, doctorWorkflowPath]) {
          expect(() => readFileSync(join(publishOffSdk, absent))).toThrow(/ENOENT/);
        }
        expect(readFileSync(join(tokenSdk, publishNpmWorkflowPath), 'utf8')).toContain('publish:');
      },
      testTimeoutMs,
    );
  });

  it(
    'f39-acceptance-5: check-no-hosted-stainless --sdk-output passes on every fixture SDK',
    async () => {
      const fixtureSdks = [
        oidcSdk,
        tokenSdk,
        publishOffSdk,
        pypiSdk,
        join(repositoryRoot, 'test/fixtures/breaking/sdk-repo'),
      ];

      for (const sdk of fixtureSdks) {
        const outcome = await runTool(
          process.execPath,
          [hostedCheckerPath, '--root', sdk, '--sdk-output'],
          repositoryRoot,
        );
        expect(outcome.exitCode, `${sdk}\n${outcome.output}`).toBe(0);
      }
    },
    testTimeoutMs,
  );
});
