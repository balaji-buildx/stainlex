#!/usr/bin/env node
// Enforces where a generator-source file lives, from what its name says it is, and what a target
// package may import.
//
// This is a harness rule, not a taste rule. An agent asked to "add a service" has to guess where it
// goes unless something tells it, and a guess that passes review once becomes the precedent for the
// next twenty. Naming the folder for every suffix removes the guess, and checking it mechanically
// removes the drift. The table below is the one in code-conventions-v1.md §1; this script only reads
// it back.
//
// Scope is every `packages/*/src`, `packages/targets/*/src` and `apps/*/src`.
// `packages/targets/*/runtime` is skipped on purpose: those files are copied verbatim into customers'
// SDKs and follow the shape of Stainless's published SDKs, so generator placement rules would break
// users (conventions §0).
//
// Usage: node tools/check-file-placement.mjs [--root <dir>]   (default: the repository)
// Output: one `<relative path>: <rule>` line per violation on stdout; exit 1 if there are any.

import { readdir, readFile } from 'node:fs/promises';
import { builtinModules } from 'node:module';
import { dirname, join, posix, relative, sep } from 'node:path';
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

/**
 * What each filename suffix means and the folder that meaning belongs in.
 *
 * Add a row here rather than inventing a folder in a pull request — this table is the definition.
 * The three adapter rows are the role nouns the conventions page names as examples
 * (`typescript.writer.ts`, `prism.mock-server.ts`, `env-secret.provider.ts`); a new role noun is a
 * new row.
 */
const folderBySuffix = [
  { suffix: '.service.ts', folder: 'services' },
  { suffix: '.writer.ts', folder: 'services' },
  { suffix: '.mock-server.ts', folder: 'services' },
  { suffix: '.provider.ts', folder: 'services' },
  { suffix: '.port.ts', folder: 'ports' },
  { suffix: '.enum.ts', folder: 'enums' },
  { suffix: '.exception.ts', folder: 'exceptions' },
  { suffix: '.schema.ts', folder: 'schemas' },
  { suffix: '.constant.ts', folder: 'constants' },
];

/** Files that belong directly in a package's `src/` root, because they describe the package. */
const packageRootFiles = [
  { matches: (fileName) => fileName.endsWith('.module.ts'), label: '*.module.ts' },
  { matches: (fileName) => fileName === 'index.ts', label: 'index.ts' },
];

/** Interfaces are named `i-thing.ts` rather than by suffix, so they get their own rule. */
const interfaceFolder = 'interfaces';

/**
 * The only packages a target writer may import, besides node built-ins and its own files.
 *
 * A target is the one place language-specific knowledge lives. If it could import the config
 * reader or the pipeline, language knowledge would leak back into the generator and every target
 * would drag the whole generator with it (architecture-v2).
 */
const targetAllowedPackages = ['@stainlex/sdk-model', '@stainlex/writer-kit'];

const builtinNames = new Set(builtinModules);

/** A package's source: `packages/<pkg>/src`, `packages/targets/<target>/src` or `apps/<app>/src`. */
const sourcePathPattern = /^(?:packages\/targets\/[^/]+|packages\/[^/]+|apps\/[^/]+)\/src\/(.+)$/;
const targetSourcePathPattern = /^(packages\/targets\/[^/]+)\/src\//;
const skippedDirectories = new Set(['node_modules', 'dist']);
const runtimeDirectoryPattern = /^packages\/targets\/[^/]+\/runtime$/;

/**
 * Matches the module specifier of a static import, a re-export, a side-effect import and a dynamic
 * `import()`. Anchored to statement starts so a specifier quoted in a comment is not read as one.
 */
const importSpecifierPattern =
  /^\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/gm;

/**
 * Converts an absolute path to the POSIX, repository-relative form the rules and messages use.
 *
 * @param {string} absolutePath a path under the project root
 * @returns {string} the relative path with `/` separators
 */
function toRelativePath(absolutePath) {
  return relative(projectRoot, absolutePath).split(sep).join('/');
}

/**
 * Yields every TypeScript file under a directory, never entering a skipped one.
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

    if (entry.isDirectory()) {
      const skipped =
        skippedDirectories.has(entry.name) || runtimeDirectoryPattern.test(toRelativePath(path));

      if (!skipped) {
        yield* walk(path);
      }
      continue;
    }

    if (entry.name.endsWith('.ts')) {
      yield path;
    }
  }
}

/**
 * Returns the placement violation for a file, if any.
 *
 * @param {string} fileName the file's own name
 * @param {string} parentFolder the folder directly containing it
 * @param {boolean} atPackageRoot whether the file sits directly in the package's `src/`
 * @returns {string | null} the rule that was broken, or null
 */
function findPlacementViolation(fileName, parentFolder, atPackageRoot) {
  const rule = folderBySuffix.find((candidate) => fileName.endsWith(candidate.suffix));

  if (rule !== undefined && parentFolder !== rule.folder) {
    return `*${rule.suffix} belongs in ${rule.folder}/`;
  }

  if (fileName.startsWith('i-') && parentFolder !== interfaceFolder) {
    return `i-*.ts belongs in ${interfaceFolder}/`;
  }

  const rootFile = packageRootFiles.find((candidate) => candidate.matches(fileName));

  if (rootFile !== undefined && !atPackageRoot) {
    return `${rootFile.label} belongs in the package's src/ root`;
  }

  return null;
}

/**
 * Returns the violation for one import specifier written inside a target package.
 *
 * @param {string} specifier the module specifier as written
 * @param {string} importingPath repo-relative path of the importing file
 * @param {string} targetPackagePath repo-relative path of the target package, e.g. `packages/targets/typescript`
 * @returns {string | null} the rule that was broken, or null
 */
function findTargetImportViolation(specifier, importingPath, targetPackagePath) {
  if (specifier.startsWith('.')) {
    const resolved = posix.normalize(posix.join(dirname(importingPath), specifier));

    return resolved.startsWith(`${targetPackagePath}/`)
      ? null
      : `a target may not import outside its own package, not '${specifier}'`;
  }

  if (
    targetAllowedPackages.includes(specifier) ||
    specifier.startsWith('node:') ||
    builtinNames.has(specifier)
  ) {
    return null;
  }

  return `a target may import only ${targetAllowedPackages.join(', ')} and node built-ins, not '${specifier}'`;
}

/**
 * Returns every violation in one source file.
 *
 * @param {string} absolutePath the file to check
 * @param {string} path its repo-relative path
 * @param {RegExpExecArray} sourceMatch the match of `sourcePathPattern`, whose group is the path inside `src/`
 * @returns {Promise<string[]>} `<path>: <rule>` lines
 */
async function findViolations(absolutePath, path, sourceMatch) {
  const segments = path.split('/');
  const fileName = segments[segments.length - 1];
  const parentFolder = segments[segments.length - 2];
  const atPackageRoot = !sourceMatch[1].includes('/');
  const found = [];
  const placementViolation = findPlacementViolation(fileName, parentFolder, atPackageRoot);

  if (placementViolation !== null) {
    found.push(`${path}: ${placementViolation}`);
  }

  const target = targetSourcePathPattern.exec(path);

  if (target === null) {
    return found;
  }

  const source = await readFile(absolutePath, 'utf8');

  for (const match of source.matchAll(importSpecifierPattern)) {
    const specifier = match[1] ?? match[2] ?? match[3];
    const importViolation = findTargetImportViolation(specifier, path, target[1]);

    if (importViolation !== null) {
      found.push(`${path}: ${importViolation}`);
    }
  }

  return found;
}

const violations = [];

for (const directory of ['packages', 'apps']) {
  for await (const absolutePath of walk(join(projectRoot, directory))) {
    const path = toRelativePath(absolutePath);
    const sourceMatch = sourcePathPattern.exec(path);

    // A spec sits beside whatever it tests, so its own name says nothing about placement, and it
    // may import test tooling that a target's product code may not.
    if (sourceMatch === null || path.endsWith('.spec.ts')) {
      continue;
    }

    violations.push(...(await findViolations(absolutePath, path, sourceMatch)));
  }
}

if (violations.length > 0) {
  console.log(violations.join('\n'));
  console.log(
    `\n${violations.length} file placement or layering violation(s). The folder for every suffix is in tools/check-file-placement.mjs.`,
  );
  process.exit(1);
}

console.log('File placement and layering rules hold.');
