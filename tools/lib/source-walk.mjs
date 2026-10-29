// What every harness checker needs to read the repository: where the root is, how to walk it, and
// how to read the module specifiers out of a TypeScript file.
//
// It exists so each checker states only its own rule. Two checkers had grown identical copies of the
// root flag, the directory walk and the path conversion, and a copy that drifts is a checker that
// quietly scans a different tree from its sibling. A third checker is already planned.

import { readdir } from 'node:fs/promises';
import { dirname, join, posix, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * Matches the module specifier of a static import, a re-export, a side-effect import and a dynamic
 * `import()`. Anchored to statement starts so a specifier quoted in a comment is not read as one.
 */
const importSpecifierPattern =
  /^\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/gm;

/**
 * Reads `--root`, falling back to the repository this script lives in.
 *
 * The flag exists so each checker's own specs can point it at a fixture tree instead of the real one.
 *
 * @returns {string} absolute directory to scan
 */
export function resolveProjectRoot() {
  const flagIndex = process.argv.indexOf('--root');

  if (flagIndex === -1) {
    return fileURLToPath(new URL('../..', import.meta.url));
  }

  const value = process.argv[flagIndex + 1];

  if (value === undefined) {
    console.error('--root needs a directory.');
    process.exit(2);
  }

  return value;
}

/**
 * Converts an absolute path to the POSIX, root-relative form the rules and messages use.
 *
 * @param {string} projectRoot the directory being scanned
 * @param {string} absolutePath a path under it
 * @returns {string} the relative path with `/` separators
 */
export function toRelativePath(projectRoot, absolutePath) {
  return relative(projectRoot, absolutePath).split(sep).join('/');
}

/**
 * Yields every file under a directory, never entering a skipped one.
 *
 * A directory that cannot be read yields nothing, because a tree that does not exist yet (no
 * `apps/` in a fresh checkout) is not a violation.
 *
 * @param {string} directory absolute path to walk
 * @param {ReadonlySet<string>} skippedDirectoryNames directory names never entered
 * @returns {AsyncGenerator<string>} absolute file paths
 */
export async function* walk(directory, skippedDirectoryNames) {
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
    } else if (!skippedDirectoryNames.has(entry.name)) {
      yield* walk(path, skippedDirectoryNames);
    }
  }
}

/**
 * Lists the module specifiers a TypeScript file imports.
 *
 * @param {string} source the file's text
 * @returns {string[]} specifiers as written, in source order
 */
export function findImportSpecifiers(source) {
  return [...source.matchAll(importSpecifierPattern)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
}

/**
 * Tells whether a relative import leaves a directory.
 *
 * @param {string} specifier the module specifier as written
 * @param {string} importingPath root-relative path of the importing file
 * @param {string} directoryPath root-relative path of the directory the import must stay inside
 * @returns {boolean} true for a relative specifier that resolves outside that directory
 */
export function isRelativeImportOutside(specifier, importingPath, directoryPath) {
  const resolved = posix.normalize(posix.join(dirname(importingPath), specifier));

  return specifier.startsWith('.') && !resolved.startsWith(`${directoryPath}/`);
}
