#!/usr/bin/env node
// Fails the build if a hosted-Stainless identifier appears in product source.
//
// Stainlex is local-first with no hosted service and no telemetry (P8), and it ships code that ends
// up in other people's SDKs. A `stainless-sdks` registry, a `pkg.stainless.com` URL, a
// `STAINLESS_API_KEY` or the `stainless-app[bot]` author would couple that output to a service that
// no longer exists. Prose and review would not survive a year of pressure, so a grep does.
//
// `X-Stainless-*` header names are wire-protocol parity (F18) and are deliberately not in the list,
// so they pass without any allow-list entry.
//
// Scope is `packages/` and `apps/`, which is product source. `wiki/` documents these names on
// purpose, `test/fixtures/` holds a deliberate leak for this checker's own spec, and `tools/` has to
// name the terms in order to look for them — none of the three is ever walked.
//
// Usage: node tools/check-no-hosted-stainless.mjs [--root <dir>]   (default: the repository)
// Output: one `<relative path>: contains '<identifier>'` line per hit on stdout; exit 1 if any.

import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * Reads `--root`, falling back to the repository this script lives in.
 *
 * The flag exists so the checker's own specs can point it at a fixture tree instead of the real one.
 *
 * @returns {string} absolute directory to scan
 */
function resolveProjectRoot() {
  const flagIndex = process.argv.indexOf('--root');

  if (flagIndex === -1) {
    return fileURLToPath(new URL('..', import.meta.url));
  }

  const value = process.argv[flagIndex + 1];

  if (value === undefined) {
    console.error('--root needs a directory.');
    process.exit(2);
  }

  return value;
}

const projectRoot = resolveProjectRoot();

const scannedDirectories = ['packages', 'apps'];
const skippedDirectories = new Set(['node_modules', 'dist', 'coverage']);

/** Identifiers that mean the hosted Stainless service, matched case-insensitively. */
const hostedIdentifiers = [
  'stainless-sdks',
  'pkg.stainless.com',
  'stainless_api_key',
  'stainless-app[bot]',
];

/**
 * Yields every file under a directory, never entering a skipped one.
 *
 * @param {string} directory absolute path to walk
 * @returns {AsyncGenerator<string>} absolute file paths
 */
async function* walk(directory) {
  let entries;

  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const path = join(directory, entry.name);

    if (!entry.isDirectory()) {
      yield path;
    } else if (!skippedDirectories.has(entry.name)) {
      yield* walk(path);
    }
  }
}

const violations = [];

for (const directory of scannedDirectories) {
  for await (const absolutePath of walk(join(projectRoot, directory))) {
    const buffer = await readFile(absolutePath);

    // A NUL byte means a binary file (an image, an archive) — nothing to read as text.
    if (buffer.includes(0)) {
      continue;
    }

    const text = buffer.toString('utf8').toLowerCase();
    const path = relative(projectRoot, absolutePath).split(sep).join('/');

    for (const identifier of hostedIdentifiers) {
      if (text.includes(identifier)) {
        violations.push(`${path}: contains '${identifier}'`);
      }
    }
  }
}

if (violations.length > 0) {
  console.log(violations.join('\n'));
  console.log(
    `\n${violations.length} hosted-Stainless identifier(s) in product source. Stainlex has no hosted service (P8).`,
  );
  process.exit(1);
}

console.log('No hosted-Stainless identifiers in product source.');
