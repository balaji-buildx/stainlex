import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import type { IChildProcessOutcome } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  copyFixture,
  discoverRuntimes,
  type ICliRun,
  type IRuntimeCandidate,
  type IRuntimeMatrixEntry,
  listFiles,
  repositoryRoot,
  resolveSuiteScratchRoot,
  runConformanceOnRuntime,
  runJson,
  runTool,
  testTimeoutMs,
  withoutCheckCommandFindings,
} from './e2e-support.js';

/**
 * The M2c TypeScript target, end to end (design §4.5). Each M2c task that proves its behaviour
 * through the CLI adds its own top-level `describe` block here; task 103 created the file.
 *
 * Each scenario copies its fixture into `test/e2e/.tmp/m2-typescript-target/<scenario>`. How the
 * CLI and the toolchain run is in `e2e-support.ts`.
 */

const scratchRoot = resolveSuiteScratchRoot('m2-typescript-target');
const acmeFixtureDirectory = join(repositoryRoot, 'test/fixtures/acme/m1');
const outputRelativePath = 'out/typescript';

/** The acme M1 fixture's target block, and the same block under the deprecated `node` name. */
const typescriptTargetLine = 'targets:\n  typescript: { package_name: acme }\n';
const nodeTargetLine = 'targets:\n  node: { package_name: acme }\n';

/** The one `.stats.yml` line that hashes the config file's bytes (D24), so it differs by design. */
const configHashLinePrefix = 'config_hash:';

/**
 * Reads every file of a built SDK, keyed by its POSIX path.
 *
 * @param outputPath - the directory the build wrote.
 * @returns each file's content, in path order.
 */
function readTree(outputPath: string): Map<string, string> {
  return new Map(
    listFiles(outputPath).map((path) => [path, readFileSync(join(outputPath, path), 'utf8')]),
  );
}

/**
 * Drops the `config_hash` line of a `.stats.yml`.
 *
 * @param content - the file's content.
 * @returns the content without that line.
 */
function withoutConfigHash(content: string | undefined): string {
  return (content ?? '')
    .split('\n')
    .filter((line) => !line.startsWith(configHashLinePrefix))
    .join('\n');
}

describe('M2c task 103: targets.node is read as targets.typescript (F21 acceptance 5)', () => {
  let typescriptBuild: ICliRun;
  let nodeBuild: ICliRun;
  let typescriptTree = new Map<string, string>();
  let nodeTree = new Map<string, string>();

  beforeAll(async () => {
    rmSync(join(scratchRoot, 'f21-acceptance-5'), { recursive: true, force: true });
    mkdirSync(join(scratchRoot, 'f21-acceptance-5'), { recursive: true });
    const typescriptDirectory = copyFixture(
      acmeFixtureDirectory,
      join(scratchRoot, 'f21-acceptance-5', 'typescript'),
    );
    const nodeDirectory = copyFixture(
      acmeFixtureDirectory,
      join(scratchRoot, 'f21-acceptance-5', 'node'),
    );
    const configPath = join(nodeDirectory, 'stainless.yml');
    const typescriptConfig = readFileSync(configPath, 'utf8');
    if (!typescriptConfig.includes(typescriptTargetLine)) {
      throw new Error('the acme M1 fixture no longer ends with its one-line TypeScript target');
    }
    writeFileSync(configPath, typescriptConfig.replace(typescriptTargetLine, nodeTargetLine));
    // One build after the other, not in parallel, to keep the machine's load down.
    typescriptBuild = await runJson(typescriptDirectory, ['build']);
    nodeBuild = await runJson(nodeDirectory, ['build']);
    typescriptTree = readTree(join(typescriptDirectory, outputRelativePath));
    nodeTree = readTree(join(nodeDirectory, outputRelativePath));
  }, testTimeoutMs * 2);

  afterAll(() => {
    rmSync(scratchRoot, { recursive: true, force: true });
  });

  it('f21-acceptance-5: a targets.node config builds byte-identical output to its targets.typescript twin', () => {
    expect(typescriptBuild.outcome.exitCode).toBe(0);
    expect(nodeBuild.outcome.exitCode).toBe(0);
    expect(nodeBuild.result.writtenTargets).toEqual(typescriptBuild.result.writtenTargets);
    expect([...nodeTree.keys()]).toEqual([...typescriptTree.keys()]);
    for (const [path, content] of typescriptTree) {
      if (path !== '.stats.yml') {
        expect(nodeTree.get(path), path).toBe(content);
      }
    }
  });

  it('only the .stats.yml config_hash differs, because it hashes the config file itself (D24)', () => {
    expect(nodeTree.get('.stats.yml')).not.toBe(typescriptTree.get('.stats.yml'));
    expect(withoutConfigHash(nodeTree.get('.stats.yml'))).toBe(
      withoutConfigHash(typescriptTree.get('.stats.yml')),
    );
  });

  it('the node build reports what its twin reports, plus one Migration/DeprecatedTarget Warning at targets.node', () => {
    const nodeFindings = withoutCheckCommandFindings(nodeBuild.result);
    const deprecatedTargetFindings = nodeFindings.filter(
      ({ code }) => code === 'Migration/DeprecatedTarget',
    );

    expect(deprecatedTargetFindings).toMatchObject([
      {
        severity: 'warning',
        location: { config: { file: 'stainless.yml', keyPath: 'targets.node' } },
      },
    ]);
    expect(nodeFindings.filter(({ code }) => code !== 'Migration/DeprecatedTarget')).toEqual(
      withoutCheckCommandFindings(typescriptBuild.result),
    );
  });
});

describe('M2c task 105: the SDK builds as ES modules and CommonJS behind an exports map (F21 acceptance 2)', () => {
  const scenarioDirectory = join(scratchRoot, 'f21-acceptance-2');
  /** The SDK's `node_modules`: a link to stainlex's installation, which holds its devDependencies. */
  let nodeModulesLink = '';
  let build: ICliRun;
  let outputPath = '';
  let productionDependencies: IChildProcessOutcome;
  let sdkBuild: IChildProcessOutcome;

  beforeAll(async () => {
    rmSync(scenarioDirectory, { recursive: true, force: true });
    mkdirSync(scenarioDirectory, { recursive: true });
    const directory = copyFixture(acmeFixtureDirectory, join(scenarioDirectory, 'acme'));
    build = await runJson(directory, ['build', '--skip-tests']);
    outputPath = join(directory, outputRelativePath);
    // Offline: npm ls reads package.json and node_modules only, and the SDK has no node_modules yet.
    // `--omit=dev` is what npm 11 expands the deprecated `--prod` to.
    productionDependencies = await runTool(
      'bash',
      ['-c', 'npm ls --omit=dev --offline'],
      outputPath,
    );
    nodeModulesLink = join(outputPath, 'node_modules');
    symlinkSync(join(repositoryRoot, 'node_modules'), nodeModulesLink, 'junction');
    sdkBuild = await runTool('bash', ['scripts/build-all'], outputPath);
  }, testTimeoutMs * 2);

  afterAll(() => {
    // The link goes first, so removing the scenario never reaches into stainlex's installation.
    if (nodeModulesLink !== '' && existsSync(nodeModulesLink)) {
      unlinkSync(nodeModulesLink);
    }
    rmSync(scenarioDirectory, { recursive: true, force: true });
  });

  it('f21-acceptance-2: npm ls --prod is empty for the acme fixture', () => {
    expect(build.outcome.exitCode).toBe(0);
    expect(productionDependencies.exitCode, productionDependencies.output).toBe(0);
    expect(productionDependencies.stdout).toContain('acme@0.1.0-alpha.1');
    expect(productionDependencies.stdout).toContain('(empty)');
  });

  it('the built SDK loads by require and by import', async () => {
    const check = "if (typeof m.Acme !== 'function') process.exit(2);";
    const required = await runTool(
      process.execPath,
      ['-e', `const m = require('acme'); ${check}`],
      outputPath,
    );
    const imported = await runTool(
      process.execPath,
      ['--input-type=module', '-e', `const m = await import('acme'); ${check}`],
      outputPath,
    );

    expect(sdkBuild.exitCode, sdkBuild.output).toBe(0);
    expect(existsSync(join(outputPath, 'dist/index.js'))).toBe(true);
    expect(existsSync(join(outputPath, 'dist/index.d.mts'))).toBe(true);
    expect(existsSync(join(outputPath, 'dist-esm'))).toBe(false);
    expect(required.exitCode, required.output).toBe(0);
    expect(imported.exitCode, imported.output).toBe(0);
  });
});

describe('M2c task 120: the runtime matrix on the dual ESM/CJS build (F21 acceptance 1, D72, TS-13)', () => {
  const scenarioDirectory = join(scratchRoot, 'f21-acceptance-1');
  const recordPath = join(scenarioDirectory, 'matrix.json');
  let candidates: IRuntimeCandidate[];
  const matrix: IRuntimeMatrixEntry[] = [];

  beforeAll(async () => {
    rmSync(scenarioDirectory, { recursive: true, force: true });
    mkdirSync(scenarioDirectory, { recursive: true });
    candidates = discoverRuntimes();
    // One runtime at a time: each run already starts up to four scenario processes.
    for (const candidate of candidates) {
      matrix.push(await runConformanceOnRuntime(scenarioDirectory, candidate));
    }
    writeFileSync(
      recordPath,
      `${JSON.stringify(matrix, null, 2)}
`,
      'utf8',
    );
  }, testTimeoutMs * 8);

  it('f21-acceptance-1 records a result for every runtime found and a gap for each one missing', () => {
    expect(matrix.map(({ name }) => name)).toEqual(candidates.map(({ name }) => name));
    for (const entry of matrix) {
      if (entry.executable === null) {
        expect(entry.gap, entry.name).not.toBe('');
        expect(entry.total, entry.name).toBe(0);
      } else {
        expect(entry.gap, entry.name).toBe('');
        expect(entry.passed + entry.failed, entry.name).toBe(entry.total);
        expect(entry.total, entry.name).toBeGreaterThan(0);
      }
    }
  });

  it('Node 24, the runtime stainlex itself runs on, passes every scenario (D64 gates it alone)', () => {
    const [defaultNode] = matrix;
    expect(defaultNode?.name).toBe('node 24');
    expect(defaultNode?.failed).toBe(0);
    expect(defaultNode?.isFailing).toBe(false);
  });
});
