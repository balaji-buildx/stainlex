#!/usr/bin/env node
// Bundles the CLI into one file, `<out>/dist/stainlex.mjs`, with its assets beside it (release 0.1, R1.1,
// task 1104), on `apps/action/tools/bundle-action.mjs`'s pattern.
//
// Every `@stainlex/*` package and every third-party dependency is inlined, except the release
// dependencies (`releaseDependencyNames`, D-3), which the published package installs beside the bundle.
// Workspace packages resolve under the `source` condition, as the tests do. The files a package reads
// from its own `import.meta.url` are shipped under `dist/tree/` and found through the asset-tree plugin
// (D-1); a dependency's WebAssembly and the AST merge's grammar files are shipped too. A missing asset
// fails the build. Not minified and not obfuscated (R-5).
//
// Needs `pnpm build` first: `packages/monitor-runners/dist/runtime` is that package's build output.
//
// Usage: node tools/bundle-cli.mjs [--out <dir>]   (from apps/cli; `pnpm bundle` runs it)
//   --out  where to write `dist/` (default: apps/cli/release, git-ignored)

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { build } from 'esbuild';

import { releaseDependencyNames } from '../src/constants/release-package.constant.ts';
import {
  actionWorkspacePaths,
  commonJsShim,
  copyGrammarFiles,
  copySideAssets,
  copyWorkspaceAssets,
  createAssetTreePlugin,
} from '../../../tools/lib/ship-assets.mjs';

/**
 * The workspace paths the CLI's packages read from `import.meta.url`: the action's, plus the monitor's
 * script sandbox, its deploy templates and the prebuilt runner runtimes `monitor bundle` copies.
 */
const cliWorkspacePaths = [
  ...actionWorkspacePaths,
  'packages/monitor/sandbox',
  'packages/monitor/templates',
  'packages/monitor-runners/dist/runtime',
];

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const repositoryRoot = resolve(packageRoot, '..', '..');

/**
 * Bundles the CLI into `<outDirectory>/dist/stainlex.mjs` and ships its assets beside it.
 *
 * @param {string} outDirectory the package directory the bundle's `dist/` is written under
 * @param {readonly string[]} externals the packages left out of the bundle and installed beside it
 * @returns {Promise<void>}
 * @throws {Error} when esbuild fails, or an asset is missing (a side asset's module is not in the
 *   bundle, a workspace path or a grammar file does not exist): the bundle would fail at run time.
 */
export async function buildCliBundle(outDirectory, externals) {
  const distDirectory = resolve(outDirectory, 'dist');
  const { metafile } = await build({
    absWorkingDir: packageRoot,
    entryPoints: ['src/main.ts'],
    outfile: resolve(distDirectory, 'stainlex.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node24',
    conditions: ['source'],
    external: [...externals],
    banner: { js: commonJsShim.join('\n') },
    plugins: [createAssetTreePlugin(repositoryRoot)],
    logLevel: 'warning',
    metafile: true,
  });
  await copySideAssets(packageRoot, distDirectory, Object.keys(metafile.inputs));
  await copyWorkspaceAssets(repositoryRoot, distDirectory, cliWorkspacePaths);
  await copyGrammarFiles(repositoryRoot, distDirectory);
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { out: { type: 'string' } } });
  await buildCliBundle(
    resolve(values.out ?? resolve(packageRoot, 'release')),
    releaseDependencyNames,
  );
}
