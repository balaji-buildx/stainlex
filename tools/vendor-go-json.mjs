#!/usr/bin/env node
// Vendors Go 1.24.0's `encoding/json` into the Go v2 runtime (M5 task 447, design decision 11).
//
// It reads `src/encoding/json` from the seeded `golang.org/toolchain@v0.0.1-go1.24.0.<GOOS>-<GOARCH>`
// module (task 465; seed it with `pnpm seed:go`), so it reads no network. It copies the package's
// non-test files into `packages/targets/go/runtime/v2/internal/encoding/json/`, applies stainlex's
// anchored edits (`tools/lib/go-json-edits.mjs`), which add the imports of the fresh `shims` and
// `sentinel` packages under the runtime module path the writer renames per SDK, and copies Go's own
// `LICENSE` beside them unchanged. Go's source is BSD; the Stainless-runtime "never copied" rule
// does not apply to it.
//
// Each file's upstream and shipped SHA-256 (of the LF text) goes into
// `packages/targets/go/vendor-manifest.json`, outside the runtime layer so it never ships. The fresh
// files beside the vendored ones (`opt.go`, `time.go`, `shims/`, `sentinel/`) are stainlex's own and
// are not in the manifest. `tools/vendor-go-json.spec.ts` checks that this tool reproduces the
// committed tree.
//
// Usage: node tools/vendor-go-json.mjs

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { goJsonEdits, vendoredGoJsonFiles } from './lib/go-json-edits.mjs';
import { listToolchainModules, planGoSeed, requireGoToolchainCache } from './seed-go-modules.mjs';

export { vendorRuntimeModulePath } from './lib/go-json-edits.mjs';

/** The Go version whose `encoding/json` is vendored; one of the seeded toolchains. */
const vendoredGoVersion = '1.24.0';

/** The upstream package directory inside the toolchain module. */
const sourcePackagePath = 'src/encoding/json';

/**
 * Plans the vendoring without reading anything.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/vendor-manifest.interface.ts').IGoJsonVendorPlan} where it reads
 *   and writes.
 */
export function planGoJsonVendor(repositoryRoot) {
  const pin = listToolchainModules().find((module) => module.includes(`-go${vendoredGoVersion}.`));
  const moduleDirectory = join(planGoSeed(repositoryRoot).moduleCacheDirectory, `${pin}`);
  return {
    moduleDirectory,
    sourceDirectory: join(moduleDirectory, sourcePackagePath),
    targetDirectory: join(repositoryRoot, 'packages/targets/go/runtime/v2/internal/encoding/json'),
    manifestPath: join(repositoryRoot, 'packages/targets/go/vendor-manifest.json'),
  };
}

/**
 * Hashes a vendored file's text.
 *
 * @param {string} content - the text, with LF line endings.
 * @returns {string} its SHA-256, in hex.
 */
export function hashVendoredContent(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Applies the edits declared for one file. An anchor must occur exactly the declared number of
 * times, so an edit never lands silently in the wrong place.
 *
 * @param {string} file - the file's name.
 * @param {string} content - the upstream text.
 * @param {readonly import('./interfaces/vendor-manifest.interface.ts').IVendorEdit[]} edits - every
 *   edit; those for other files are skipped.
 * @returns {string} the edited text.
 * @throws {Error} when an anchor occurs another number of times than declared.
 */
export function applyVendorEdits(file, content, edits) {
  return edits
    .filter((edit) => edit.file === file)
    .reduce((text, { anchor, replacement, occurrences }) => {
      const found = text.split(anchor).length - 1;
      if (found !== occurrences) {
        throw new Error(
          `${file}: the anchor ${JSON.stringify(anchor.slice(0, 60))} occurs ${found} times, not ${occurrences}`,
        );
      }
      return text.replaceAll(anchor, replacement);
    }, content);
}

/**
 * Renders one vendored file from its upstream text.
 *
 * @param {string} moduleDirectory - the toolchain module's root.
 * @param {string} path - its path in the vendored package.
 * @param {string} sourcePath - its path in the module.
 * @returns {import('./interfaces/vendor-manifest.interface.ts').IVendoredFile} the file.
 */
function renderFile(moduleDirectory, path, sourcePath) {
  const source = readFileSync(join(moduleDirectory, sourcePath), 'utf8').replace(/\r\n/g, '\n');
  const content = applyVendorEdits(path, source, goJsonEdits);
  return {
    path,
    sourcePath,
    sourceSha256: hashVendoredContent(source),
    sha256: hashVendoredContent(content),
    content,
  };
}

/**
 * Renders every vendored file, `LICENSE` included, from the seeded toolchain module.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 * @returns {import('./interfaces/vendor-manifest.interface.ts').IVendoredFile[]} the files, sorted
 *   by path.
 * @throws {Error} naming `pnpm seed:go` when the toolchain module is not seeded.
 */
export function renderVendoredGoJson(repositoryRoot) {
  requireGoToolchainCache(repositoryRoot);
  const { moduleDirectory } = planGoJsonVendor(repositoryRoot);
  const goFiles = vendoredGoJsonFiles.map((name) =>
    renderFile(moduleDirectory, name, `${sourcePackagePath}/${name}`),
  );
  return [renderFile(moduleDirectory, 'LICENSE', 'LICENSE'), ...goFiles];
}

/**
 * Writes the vendored files and the manifest.
 *
 * @param {string} repositoryRoot - the stainlex checkout.
 */
export function vendorGoJson(repositoryRoot) {
  const plan = planGoJsonVendor(repositoryRoot);
  const files = renderVendoredGoJson(repositoryRoot);
  mkdirSync(plan.targetDirectory, { recursive: true });
  for (const file of files) {
    writeFileSync(join(plan.targetDirectory, file.path), file.content);
  }
  const manifest = {
    source: `golang.org/toolchain@v0.0.1-go${vendoredGoVersion} ${sourcePackagePath}`,
    files: files.map(({ path, sourcePath, sourceSha256, sha256 }) => ({
      path,
      sourcePath,
      sourceSha256,
      sha256,
    })),
  };
  writeFileSync(plan.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`vendored ${files.length} files into ${plan.targetDirectory}`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  vendorGoJson(fileURLToPath(new URL('..', import.meta.url)));
}
