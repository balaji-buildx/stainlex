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
import { buildToolchainProject } from './toolchain-lockfile.mjs';
import {
  copyGrammarFiles,
  copySideAssets,
  copyWorkspaceAssets,
  createAssetTreePlugin,
} from '../../../tools/lib/ship-assets.mjs';

/**
 * The workspace paths, relative to the repository root, that packages read from `import.meta.url` and
 * `import.meta.dirname`. Each is a file or a directory; a directory is shipped whole.
 * `packages/conformance/.fixtures/` is deliberately absent: it is built at run time.
 */
const actionWorkspacePaths = [
  'packages/conformance/scenarios',
  'packages/conformance/fixtures',
  'packages/surface/readers',
  'packages/targets/go/runtime',
  'packages/targets/go/conformance',
  'packages/targets/python/runtime',
  'packages/targets/python/conformance',
  'packages/targets/typescript/runtime',
  'packages/targets/typescript/conformance',
];

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const repositoryRoot = resolve(packageRoot, '..', '..');
const { values } = parseArgs({ options: { out: { type: 'string' } } });
const outDirectory = resolve(values.out ?? resolve(packageRoot, 'dist'));

// A CommonJS dependency (TypeScript's compiler among them) calls `require` and reads `__filename`
// and `__dirname`, none of which an ES module has, so the banner defines them. The imports are
// aliased, because a bundled module may import `createRequire` or `fileURLToPath` under its own name.
const commonJsShim = [
  "import { createRequire as createBundleRequire } from 'node:module';",
  "import { dirname as bundleDirname } from 'node:path';",
  "import { fileURLToPath as bundleFileUrlToPath } from 'node:url';",
  'const require = createBundleRequire(import.meta.url);',
  'const __filename = bundleFileUrlToPath(import.meta.url);',
  'const __dirname = bundleDirname(__filename);',
];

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
const toolchainProject = buildToolchainProject(repositoryRoot);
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
