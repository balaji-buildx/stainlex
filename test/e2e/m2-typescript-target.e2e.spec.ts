import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  copyFixture,
  type ICliRun,
  listFiles,
  repositoryRoot,
  resolveSuiteScratchRoot,
  runJson,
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
