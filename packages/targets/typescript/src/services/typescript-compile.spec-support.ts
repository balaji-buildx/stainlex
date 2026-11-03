import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

/** The repository root, whose TypeScript compiler and Node types the strict compile uses. */
const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/**
 * Declares the three test-runner globals a generated test uses, so the tests type-check without a
 * test runner's types.
 */
const testGlobals = [
  'declare function describe(name: string, body: () => void): void;',
  'declare function test(name: string, body: () => Promise<void> | void): void;',
  'declare function expect(value: unknown): { toBeDefined(): void };',
  '',
].join('\n');

/** The outcome of one compile of a generated SDK. */
export interface ICompileOutcome {
  /** tsc's exit status: `0` when the SDK compiles. */
  status: number | null;
  /** tsc's output, which is empty on success. */
  output: string;
}

/**
 * Writes a generated SDK's `src/` to a fresh directory and type-checks it with `tsc` under the
 * flags a Stainless-shaped SDK uses: the runtime's own (`strict`, `exactOptionalPropertyTypes`,
 * `noUncheckedIndexedAccess`, ...).
 *
 * @param files - the writer's output.
 * @param parentDirectory - the directory to create the SDK's directory in.
 * @param testedPackageName - the SDK's package name, which its generated tests import: when given,
 *   `tests/` is type-checked too, with the package name resolved to the SDK's `src/index.ts`.
 * @returns tsc's exit status and its output, which is empty on success.
 */
export function compileStrictly(
  files: readonly IOutputFile[],
  parentDirectory: string,
  testedPackageName: string | null = null,
): ICompileOutcome {
  const directory = mkdtempSync(join(parentDirectory, 'sdk-'));
  const writtenRoots = testedPackageName === null ? ['src/'] : ['src/', 'tests/'];
  for (const file of files.filter(({ path }) =>
    writtenRoots.some((root) => path.startsWith(root)),
  )) {
    const target = join(directory, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  const runtimeConfig = readFileSync(
    join(repositoryRoot, 'packages/targets/typescript/runtime/tsconfig.json'),
    'utf8',
  );
  const typedConfig = runtimeConfig.replace(
    '"types": ["node"],',
    `"types": ["node"], "typeRoots": [${JSON.stringify(join(repositoryRoot, 'node_modules/@types'))}],`,
  );
  if (testedPackageName !== null) {
    mkdirSync(join(directory, 'tests'), { recursive: true });
    writeFileSync(join(directory, 'tests/globals.d.ts'), testGlobals);
  }
  writeFileSync(
    join(directory, 'tsconfig.json'),
    testedPackageName === null
      ? typedConfig
      : typedConfig
          .replace(
            '"compilerOptions": {',
            `"compilerOptions": { "baseUrl": ".", "paths": { ${JSON.stringify(testedPackageName)}: ["src/index.ts"] },`,
          )
          .replace('"include": ["src/**/*.ts"]', '"include": ["src/**/*.ts", "tests/**/*.ts"]'),
  );
  const run = spawnSync(
    process.execPath,
    [join(repositoryRoot, 'node_modules/typescript/bin/tsc'), '-p', directory],
    { encoding: 'utf8' },
  );
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}
