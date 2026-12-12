#!/usr/bin/env node
// Builds the monitor's two prebuilt runtimes (F48, M16 task 1009), on `apps/action/tools/bundle-action.mjs`'s pattern:
// `src/aws-lambda.entry.ts` to `dist/runtime/aws-lambda/index.mjs` and `src/cloudflare-workers.entry.ts` to
// `dist/runtime/cloudflare-workers/index.mjs`. `monitor bundle` (task 1011) copies one of them byte for byte and
// writes the bundle's `monitor-data.mjs` beside it, so that module stays an import of the runtime, never bundled.
//
// Workspace packages resolve under the `source` condition, as the tests do, so no package has to be built first. The
// generator packages on the run path declare `"sideEffects": false`, which lets esbuild drop the modules the run never
// reaches, and with them their Node built-ins. The Workers runtime is then scanned: Workers (without `nodejs_compat`)
// has no Node built-ins (imported or `require`d), no `Buffer`, `process` or `setImmediate`, and refuses `eval` and
// `new Function`, so any of those fails the build.
//
// Usage: node tools/bundle-monitor-runtimes.mjs   (from packages/monitor-runners; `pnpm build` runs it)

import { builtinModules } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));

/** The bundle's data module (appendix §B.1), imported by the runtime beside it and never bundled. */
const dataModuleExternal = '*/monitor-data.mjs';

/** The Node built-ins, with and without the `node:` prefix. */
const nodeBuiltins = new Set(
  builtinModules.flatMap((name) => [name, `node:${name.replace(/^node:/, '')}`]),
);

/**
 * Every module specifier of an `import`, `export … from`, `import()` or `require()` in bundled output. `require(` has no
 * leading word boundary, so esbuild's `__require(` (a CommonJS dependency's `require` inside an ES module) matches too.
 */
const moduleSpecifierPattern = /(?:\bfrom|\bimport|require\()\s*\(?\s*["']([^"']+)["']/g;

/** What the Workers runtime may not hold besides a Node built-in import, and why. */
const workersForbiddenPatterns = [
  { pattern: /\beval\s*\(/, finding: 'calls eval(), which Workers refuses' },
  { pattern: /\bnew\s+Function\b/, finding: 'calls new Function, which Workers refuses' },
  {
    pattern: /\bBuffer\b/,
    finding: 'names Buffer, which Workers has not got without nodejs_compat',
  },
  {
    pattern: /(?<![.\w$])process\b/,
    finding: 'names process, which Workers has not got without nodejs_compat',
  },
  {
    pattern: /\bsetImmediate\b/,
    finding: 'names setImmediate, which Workers has not got without nodejs_compat',
  },
  // esbuild's stand-in for a CommonJS dependency's `require` of a module it left external, which throws
  // `Dynamic require of … is not supported` on Workers. Its own `__commonJS` helper declares a `function __require()`,
  // which is not a call.
  {
    pattern: /(?<!function\s)__require\(/,
    finding: 'calls __require(), which throws on Workers',
  },
];

/**
 * A comment, or a one-line string literal, in bundled text. The forbidden patterns are tested with every comment and
 * every string that holds whitespace blanked, because those are prose: `yaml`'s browser build names `Buffer` only in a
 * comment and an error message (M16 task 1031). A string without whitespace may be a global read through brackets,
 * such as `globalThis["process"]`, so it stays scanned. A regex literal holding `//` or a quote can blank the rest of
 * its own line; the module specifiers are always read from the unblanked text.
 */
const proseOrCommentPattern =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;

// A CommonJS dependency calls `require` for a Node built-in, which an ES module does not have, so the Lambda runtime
// defines it. The import is aliased, because a bundled module may import `createRequire` under its own name.
const lambdaCommonJsShim = [
  "import { createRequire as createBundleRequire } from 'node:module';",
  'const require = createBundleRequire(import.meta.url);',
].join('\n');

/** The options both runtimes share: one ES module, bundled from source, the data module left out. */
const sharedOptions = {
  absWorkingDir: packageRoot,
  bundle: true,
  format: 'esm',
  conditions: ['source'],
  logLevel: 'warning',
  write: false,
};

/**
 * Lists what in a built Workers runtime, or a bundle's data module (task 1011), Workers cannot run.
 *
 * @param {string} runtime the bundled text
 * @returns {string[]} one finding per problem, empty when the runtime is clean
 */
export function scanWorkersRuntime(runtime) {
  const builtins = [...runtime.matchAll(moduleSpecifierPattern)]
    .map((match) => match[1])
    .filter((specifier) => nodeBuiltins.has(specifier));
  const code = runtime.replace(proseOrCommentPattern, (match) =>
    match.startsWith('/') || /\s/.test(match) ? ' ' : match,
  );
  return [
    ...[...new Set(builtins)].map((specifier) => `imports the Node built-in "${specifier}"`),
    ...workersForbiddenPatterns
      .filter(({ pattern }) => pattern.test(code))
      .map(({ finding }) => finding),
  ];
}

/**
 * Writes one built runtime, LF only as esbuild emits it.
 *
 * @param {string} outFile where to write
 * @param {string} runtime the bundled text
 * @returns {Promise<void>} once written
 */
async function writeRuntime(outFile, runtime) {
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, runtime);
}

/**
 * Builds the Lambda runtime: Node 22 or later, so Node built-ins stay imports of the platform.
 *
 * @param {string} entryPoint the entry to bundle
 * @param {string} outFile where to write the runtime
 * @returns {Promise<void>} once written
 */
async function buildLambdaRuntime(entryPoint, outFile) {
  const { outputFiles } = await build({
    ...sharedOptions,
    entryPoints: [entryPoint],
    outfile: outFile,
    platform: 'node',
    target: 'node22',
    external: [dataModuleExternal],
    banner: { js: lambdaCommonJsShim },
  });
  await writeRuntime(outFile, outputFiles[0].text);
}

/**
 * Builds a Workers runtime and refuses it when it holds what Workers cannot run.
 *
 * Node built-ins are left as imports rather than failing to resolve, so a module that the run never reaches can still
 * be dropped by tree shaking, and one that stays is named by the scan.
 *
 * @param {string} entryPoint the entry to bundle
 * @param {string} outFile where to write the runtime
 * @returns {Promise<void>} once written
 * @throws {Error} naming the entry and every finding, when the scan finds any; nothing is written then
 */
export async function buildWorkersRuntime(entryPoint, outFile) {
  const { outputFiles } = await build({
    ...sharedOptions,
    entryPoints: [entryPoint],
    outfile: outFile,
    platform: 'browser',
    target: 'es2022',
    conditions: [...sharedOptions.conditions, 'workerd', 'worker'],
    external: [dataModuleExternal, ...nodeBuiltins],
  });
  const runtime = outputFiles[0].text;
  const findings = scanWorkersRuntime(runtime);
  if (findings.length > 0) {
    throw new Error(
      `The Workers runtime of ${entryPoint} cannot run on Workers: it ${findings.join('; it ')}.`,
    );
  }
  await writeRuntime(outFile, runtime);
}

/**
 * Builds both prebuilt runtimes, `<outDirectory>/aws-lambda/index.mjs` and `<outDirectory>/cloudflare-workers/index.mjs`.
 *
 * @param {string} outDirectory where to write them; the package build uses `dist/runtime`
 * @returns {Promise<void>} once both are written
 * @throws {Error} when the Workers runtime fails its scan
 */
export async function buildMonitorRuntimes(outDirectory) {
  await buildWorkersRuntime(
    resolve(packageRoot, 'src', 'cloudflare-workers.entry.ts'),
    resolve(outDirectory, 'cloudflare-workers', 'index.mjs'),
  );
  await buildLambdaRuntime(
    resolve(packageRoot, 'src', 'aws-lambda.entry.ts'),
    resolve(outDirectory, 'aws-lambda', 'index.mjs'),
  );
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildMonitorRuntimes(resolve(packageRoot, 'dist', 'runtime'));
}
