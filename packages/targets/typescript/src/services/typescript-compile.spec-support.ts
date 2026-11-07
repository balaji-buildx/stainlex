import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

/** The repository root, whose TypeScript compiler and Node types the strict compile uses. */
const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/**
 * Declares the three test-runner globals a generated test uses, `test.skip` among them (D4), so the
 * tests type-check without a test runner's types.
 */
const testGlobals = [
  'declare function describe(name: string, body: () => void): void;',
  'declare const test: {',
  '  (name: string, body: () => Promise<void> | void): void;',
  '  skip(name: string, body: () => Promise<void> | void): void;',
  '};',
  'declare function expect(value: unknown): { toBeDefined(): void };',
  '',
].join('\n');

/** The compiler options the strict compile sets on top of the runtime's own. */
interface ITsconfigCompilerOptions {
  /** Where the compiler finds the Node types. */
  typeRoots?: string[];
  /** `false` for the plain consumer, which sets none of the SDK's extra strictness flags. */
  exactOptionalPropertyTypes?: boolean;
  /** As above. */
  noUncheckedIndexedAccess?: boolean;
  /** As above. */
  noPropertyAccessFromIndexSignature?: boolean;
  /** As above. */
  noImplicitReturns?: boolean;
  /** As above. */
  noImplicitOverride?: boolean;
  /** `false` for the plain consumer, which type-checks the SDK's declarations too. */
  skipLibCheck?: boolean;
  /** The base of `paths`. */
  baseUrl?: string;
  /**
   * Resolves the SDK's package name to its entry point, and `<pkg>/<path>` to `src/<path>`, for
   * the generated tests, as AN's root tsconfig `paths` do for its tests (AN-M2c 4). A consumer's
   * deep import such as `<pkg>/pagination` resolves through the built package's `exports` map
   * instead (artefacts' `sdk-exports.acceptance.spec.ts`).
   */
  paths?: Readonly<Record<string, string[]>>;
}

/** The part of a tsconfig the strict compile reads and rewrites. */
interface ITsconfig {
  /** The compiler options: the runtime's own, plus the ones above. */
  compilerOptions: ITsconfigCompilerOptions;
  /** The files to check. */
  include?: string[];
}

/** Starts the output of a failed plain-`strict` compile, to tell it from a failed SDK-flags one. */
export const plainStrictOutputPrefix = '[plain strict consumer]';

/** The outcome of one compile of a generated SDK. */
export interface ICompileOutcome {
  /** tsc's exit status: `0` when the SDK compiles. */
  status: number | null;
  /** tsc's output, which is empty on success. */
  output: string;
}

/**
 * Builds the tsconfig of one strict compile: the runtime's own options, or a plain-`strict`
 * consumer's, with the generated tests and the package-name mapping when tests are checked.
 */
function buildTsconfig(testedPackageName: string | null, isPlainStrict: boolean): ITsconfig {
  const runtimeConfig = JSON.parse(
    readFileSync(join(repositoryRoot, 'packages/targets/typescript/runtime/tsconfig.json'), 'utf8'),
  ) as ITsconfig;
  const typeRoots = [join(repositoryRoot, 'node_modules/@types')];
  const flags: ITsconfigCompilerOptions = isPlainStrict
    ? {
        exactOptionalPropertyTypes: false,
        noUncheckedIndexedAccess: false,
        noPropertyAccessFromIndexSignature: false,
        noImplicitReturns: false,
        noImplicitOverride: false,
        skipLibCheck: false,
      }
    : {};
  const compilerOptions = { ...runtimeConfig.compilerOptions, ...flags, typeRoots };
  return testedPackageName === null
    ? { ...runtimeConfig, compilerOptions }
    : {
        compilerOptions: {
          ...compilerOptions,
          baseUrl: '.',
          paths: {
            [testedPackageName]: ['src/index.ts'],
            [`${testedPackageName}/*`]: ['src/*'],
          },
        },
        include: ['src/**/*.ts', 'tests/**/*.ts'],
      };
}

/**
 * Writes a generated SDK's `src/` to a fresh directory and type-checks it with `tsc` under one set
 * of flags: the runtime's own (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`,
 * ...), or, with `isPlainStrict`, a consumer's whose tsconfig sets only `strict`: none of those
 * extra flags, and `skipLibCheck` off.
 */
function compileUnderFlags(
  files: readonly IOutputFile[],
  parentDirectory: string,
  testedPackageName: string | null,
  isPlainStrict: boolean,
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
  if (testedPackageName !== null) {
    mkdirSync(join(directory, 'tests'), { recursive: true });
    writeFileSync(join(directory, 'tests/globals.d.ts'), testGlobals);
  }
  writeFileSync(
    join(directory, 'tsconfig.json'),
    JSON.stringify(buildTsconfig(testedPackageName, isPlainStrict)),
  );
  const run = spawnSync(
    process.execPath,
    [join(repositoryRoot, 'node_modules/typescript/bin/tsc'), '-p', directory],
    { encoding: 'utf8' },
  );
  return { status: run.status, output: `${run.stdout}${run.stderr}` };
}

/**
 * Type-checks a generated SDK with `tsc` as both kinds of consumer it must serve (R35): first under
 * the flags a Stainless-shaped SDK uses (the runtime's own: `exactOptionalPropertyTypes`,
 * `noUncheckedIndexedAccess`, ...), then as a consumer whose tsconfig sets only `strict`, with
 * `skipLibCheck` off so the SDK's declarations are checked too.
 *
 * @param files - the writer's output.
 * @param parentDirectory - the directory to create the SDK's directories in.
 * @param testedPackageName - the SDK's package name, which its generated tests import: when given,
 *   `tests/` is type-checked too, with the package name resolved to the SDK's `src/index.ts`.
 * @returns the first compile that fails, or, when both succeed, the clean outcome. A plain-`strict`
 *   failure's output starts with {@link plainStrictOutputPrefix}, so a reader can tell which
 *   compile failed.
 */
export function compileStrictly(
  files: readonly IOutputFile[],
  parentDirectory: string,
  testedPackageName: string | null = null,
): ICompileOutcome {
  const sdkFlagsOutcome = compileUnderFlags(files, parentDirectory, testedPackageName, false);
  if (sdkFlagsOutcome.status !== 0) {
    return sdkFlagsOutcome;
  }
  const plainOutcome = compileUnderFlags(files, parentDirectory, testedPackageName, true);
  return plainOutcome.status === 0
    ? plainOutcome
    : {
        ...plainOutcome,
        output: `${plainStrictOutputPrefix}
${plainOutcome.output}`,
      };
}
