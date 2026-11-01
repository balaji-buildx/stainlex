import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

/** The repository root, whose TypeScript compiler and Node types the strict compile uses. */
const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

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
 * @returns tsc's exit status and its output, which is empty on success.
 */
export function compileStrictly(
  files: readonly IOutputFile[],
  parentDirectory: string,
): ICompileOutcome {
  const directory = mkdtempSync(join(parentDirectory, 'sdk-'));
  for (const file of files.filter(({ path }) => path.startsWith('src/'))) {
    const target = join(directory, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  const runtimeConfig = readFileSync(
    join(repositoryRoot, 'packages/targets/typescript/runtime/tsconfig.json'),
    'utf8',
  );
  writeFileSync(
    join(directory, 'tsconfig.json'),
    runtimeConfig.replace(
      '"types": ["node"],',
      `"types": ["node"], "typeRoots": [${JSON.stringify(join(repositoryRoot, 'node_modules/@types'))}],`,
    ),
  );
  const run = spawnSync(
    process.execPath,
    [join(repositoryRoot, 'node_modules/typescript/bin/tsc'), '-p', directory],
    { encoding: 'utf8' },
  );
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}
