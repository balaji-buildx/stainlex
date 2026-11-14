#!/usr/bin/env node
// Bundles the action into one self-contained file, `dist/main.mjs` (M6 task 585).
//
// A runner checks out a JavaScript action without `node_modules`, so every `@stainlex/*` package and
// every third-party dependency is inlined. Workspace packages resolve under the `source` condition,
// the same one the tests use, so no package has to be built first.
//
// Workspace files that a package resolves from `import.meta.url` (target runtimes, conformance
// templates) are not copied yet: nothing in the action reads them until a mode lands (586 onward).
//
// Usage: node tools/bundle-action.mjs   (from apps/action; `pnpm build` runs it)

import { copyFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));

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

/**
 * Files a bundled module reads from beside itself at import time, so they are copied beside
 * `dist/main.mjs`: Ruff's WebAssembly binary, which the Python target's formatter loads through
 * `__dirname`. Keyed by the module's file name, because its directory is pnpm's, not ours.
 */
const sideAssets = [{ module: 'ruff_wasm.js', asset: 'ruff_wasm_bg.wasm' }];

const { metafile } = await build({
  absWorkingDir: packageRoot,
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  conditions: ['source'],
  banner: { js: commonJsShim.join('\n') },
  logLevel: 'warning',
  metafile: true,
});

for (const input of Object.keys(metafile.inputs)) {
  for (const { module, asset } of sideAssets) {
    if (basename(input) === module) {
      await copyFile(join(packageRoot, dirname(input), asset), join(packageRoot, 'dist', asset));
    }
  }
}
