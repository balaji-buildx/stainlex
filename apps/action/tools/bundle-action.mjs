#!/usr/bin/env node
// Bundles the action into one self-contained file, `dist/main.mjs` (M6 tasks 585, 586).
//
// A runner checks out a JavaScript action without `node_modules`, so every `@stainlex/*` package and
// every third-party dependency is inlined. Workspace packages resolve under the `source` condition,
// the same one the tests use, so no package has to be built first.
//
// The files a package reads from its own `import.meta.url` (target runtimes, conformance templates,
// scenarios, fixtures), a dependency's side assets (Ruff's and web-tree-sitter's WebAssembly) and the
// AST merge's grammar files are shipped beside the bundle; see
// `tools/lib/ship-assets.mjs`. A missing side asset fails the build. The check toolchain's npm project, `dist/check-toolchain/` (`package.json` and a
// `package-lock.json` derived from `pnpm-lock.yaml`), is what the action installs with `npm ci` when a
// runner names no toolchain (M6 task 596).
//
// Usage: node tools/bundle-action.mjs [--out <dir>]   (from apps/action; `pnpm build` runs it)
//   --out  where to write (default: apps/action/dist)

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { build } from 'esbuild';

import {
  checkToolchainLockfileName,
  checkToolchainManifestName,
  checkToolchainProjectDirectoryName,
} from '../src/constants/check-toolchain.constant.ts';
import { checkToolchainPackages } from './check-toolchain.mjs';
import { buildToolchainProject } from './toolchain-lockfile.mjs';
import {
  actionWorkspacePaths,
  commonJsShim,
  copyGrammarFiles,
  copySideAssets,
  copyWorkspaceAssets,
  createAssetTreePlugin,
} from '../../../tools/lib/ship-assets.mjs';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const repositoryRoot = resolve(packageRoot, '..', '..');
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const outDirectory = resolve(values.out ?? resolve(packageRoot, 'dist'));

const { metafile } = await build({
  absWorkingDir: packageRoot,
  entryPoints: ['src/main.ts'],
  outfile: resolve(outDirectory, 'main.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  conditions: ['source'],
  banner: { js: commonJsShim.join('\n') },
  plugins: [createAssetTreePlugin(repositoryRoot)],
  logLevel: 'warning',
  metafile: true,
});

await copySideAssets(packageRoot, outDirectory, Object.keys(metafile.inputs));
await copyWorkspaceAssets(repositoryRoot, outDirectory, actionWorkspacePaths);
await copyGrammarFiles(repositoryRoot, outDirectory);
/** The toolchain project's name in its `package.json`. */
const toolchainProjectName = 'stainlex-check-toolchain';

const toolchainProject = buildToolchainProject(repositoryRoot, {
  name: toolchainProjectName,
  version: '0.0.0',
  isPrivate: true,
  packageNames: checkToolchainPackages,
});
const toolchainDirectory = resolve(outDirectory, checkToolchainProjectDirectoryName);
await mkdir(toolchainDirectory, { recursive: true });
await writeFile(
  resolve(toolchainDirectory, checkToolchainManifestName),
  `${JSON.stringify(toolchainProject.packageJson, null, 2)}\n`,
);
await writeFile(
  resolve(toolchainDirectory, checkToolchainLockfileName),
  `${JSON.stringify(toolchainProject.packageLock, null, 2)}\n`,
);
