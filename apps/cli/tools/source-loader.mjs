// A Node module-customization hook that runs the workspace's TypeScript source without a build.
//
// It does what the `source` export condition and Vitest do for the specs: workspace packages resolve
// to `src/index.ts`, a relative `./x.js` import is read from `./x.ts` (the code conventions write
// every import with its output extension), and each `.ts` file is transformed by esbuild, which
// handles the enums and constructor parameter properties Node's own type stripping refuses.
// Registered by `generate-cli-reference.mjs`, so the reference is generated from source and `pnpm
// harness` needs no `pnpm build` first.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { transform } from 'esbuild';

const relativeJsSpecifier = /^\.{1,2}\/.*\.js$/u;

/**
 * Resolves under the `source` condition, retrying a missing relative `.js` import as `.ts`.
 *
 * @param {string} specifier the import as written
 * @param {import('node:module').ResolveHookContext} context the importing module and conditions
 * @param {Function} nextResolve the next resolver in the chain
 * @returns {Promise<import('node:module').ResolveFnOutput>} the resolved module
 */
export async function resolve(specifier, context, nextResolve) {
  const sourceContext = { ...context, conditions: [...context.conditions, 'source'] };
  try {
    return await nextResolve(specifier, sourceContext);
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !relativeJsSpecifier.test(specifier)) {
      throw error;
    }
    return nextResolve(specifier.replace(/\.js$/u, '.ts'), sourceContext);
  }
}

/**
 * Loads a `.ts` file as an ES module transformed by esbuild; every other file as Node would.
 *
 * @param {string} url the module's URL
 * @param {import('node:module').LoadHookContext} context the load context
 * @param {Function} nextLoad the next loader in the chain
 * @returns {Promise<import('node:module').LoadFnOutput>} the module's source
 */
export async function load(url, context, nextLoad) {
  if (!url.startsWith('file:') || !url.endsWith('.ts')) {
    return nextLoad(url, context);
  }
  const source = await readFile(fileURLToPath(url), 'utf8');
  const { code } = await transform(source, {
    loader: 'ts',
    format: 'esm',
    target: 'node24',
    sourcefile: fileURLToPath(url),
  });
  return { format: 'module', source: code, shortCircuit: true };
}
