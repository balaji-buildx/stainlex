import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { repositoryRoot } from './parity-run-support.js';
import { childOutputLimitChars } from './parity-workspace.js';
import { installBaselineToolchain } from './typescript-baseline-toolchain.js';

/** The baseline whose pinned toolchain holds `@types/node` 20, the Node floor's types (D96). */
const floorBaseline = 'hypeman-ts-22f83f9d';

/** The TypeScript runtime tree, which ships into every SDK, as a POSIX path for `tsc`'s globs. */
const runtimeDirectory = join(repositoryRoot, 'packages/targets/typescript/runtime')
  .split(sep)
  .join('/');

/** The scratch directory the baseline's toolchain is installed in. */
let toolchainDirectory = '';

beforeAll(() => {
  toolchainDirectory = mkdtempSync(join(tmpdir(), 'stainlex-runtime-type-floor-'));
  installBaselineToolchain(floorBaseline, toolchainDirectory);
}, 600_000);

afterAll(() => {
  rmSync(toolchainDirectory, { recursive: true, force: true });
});

describe('the TypeScript runtime against the Node floor types', () => {
  it('hypeman-ts-22f83f9d H1-floor: the runtime and its shipped tests type-check against the pinned @types/node 20 (no global navigator or WebSocket)', () => {
    const typesManifest = readFileSync(
      join(toolchainDirectory, 'node_modules/@types/node/package.json'),
      'utf8',
    );
    const configPath = join(toolchainDirectory, 'tsconfig.floor.json');
    writeFileSync(
      configPath,
      JSON.stringify({
        extends: `${runtimeDirectory}/tsconfig.json`,
        compilerOptions: { typeRoots: [join(toolchainDirectory, 'node_modules/@types')] },
        include: [`${runtimeDirectory}/src/**/*.ts`, `${runtimeDirectory}/tests/**/*.ts`],
        exclude: [`${runtimeDirectory}/src/**/*.spec.ts`],
      }),
    );

    const outcome = spawnSync(
      process.execPath,
      [join(toolchainDirectory, 'node_modules/typescript/bin/tsc'), '-p', configPath],
      { encoding: 'utf8', maxBuffer: childOutputLimitChars, windowsHide: true },
    );

    expect(typesManifest).toMatch(/"version": "20\./);
    expect({ status: outcome.status, output: `${outcome.stdout}${outcome.stderr}` }).toEqual({
      status: 0,
      output: '',
    });
  }, 300_000);
});
