// Derives the check toolchain's npm lockfile from `pnpm-lock.yaml` (M6 task 596, fix round 2, I2),
// offline, so the action installs the toolchain with `npm ci --ignore-scripts`: every package, the
// transitive ones too, at the version and integrity stainlex itself is tested with, and no install
// script runs. (The closure's only install script is `@scarf/scarf`'s `postinstall`, a usage report;
// no package needs one.)
//
// The tree is npm's `node_modules` layout: each package as shallow as it can go without shadowing a
// different version another package resolves. Every edge is then resolved the way Node does, nearest
// `node_modules` first, and a tree in which any edge would load another version fails the build, so a
// lockfile is either correct or not written.
//
// UNCONFIRMED, no pinned read of npm's docs and no network to try it: that `npm ci` accepts entries
// with `version` and `integrity` but no `resolved` (it then fetches `<name>@<version>` from the
// configured registry and checks the integrity), and lockfile version 3's field names.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';

/** A resolved version, with no peer suffix and no protocol: anything else fails the build. */
const plainVersion = /^\d+\.\d+\.\d+(?:-[\w.]+)?$/;

/**
 * Splits a snapshot key or a dependency value into its parts.
 *
 * @param {string} name the package name, or `''` to read it from a `name@version` key
 * @param {string} value a `name@version(peers)` key, or a `version(peers)` value
 * @returns {{ name: string, version: string, key: string }} the name, the plain version and the
 *   snapshot key
 */
function readSnapshotRef(name, value) {
  const at = value.indexOf('@', 1);
  const packageName = name === '' ? value.slice(0, at) : name;
  const versioned = name === '' ? value.slice(at + 1) : value;
  const version = versioned.split('(')[0];
  if (!plainVersion.test(version)) {
    throw new Error(
      `pnpm-lock.yaml gives ${packageName} the version '${versioned}', which the toolchain lockfile cannot pin.`,
    );
  }
  return { name: packageName, version, key: `${packageName}@${versioned}` };
}

/** The `node_modules` directories Node searches from a package's path, nearest first. */
function listSearchDirectories(path) {
  const directories = [];
  let current = path;
  while (current !== '') {
    directories.push(`${current}/node_modules`);
    const parent = current.lastIndexOf('/node_modules/');
    current = parent === -1 ? '' : current.slice(0, parent);
  }
  directories.push('node_modules');
  return directories;
}

/** Finds where a dependency resolves from a path: the nearest placed copy, or `undefined`. */
function resolveFrom(placed, path, name) {
  return listSearchDirectories(path)
    .map((directory) => `${directory}/${name}`)
    .find((candidate) => placed.has(candidate));
}

/**
 * Places every package of the closure, breadth first, each as shallow as it can go.
 *
 * @returns {Map<string, { name: string, version: string, key: string }>} the packages by path
 */
function placeClosure(snapshots, roots) {
  const placed = new Map();
  const queue = roots.map((ref) => ({ from: '', ref }));
  while (queue.length > 0) {
    const { from, ref } = queue.shift();
    const directories = listSearchDirectories(from);
    const nearest = directories.findIndex((directory) => placed.has(`${directory}/${ref.name}`));
    if (
      nearest !== -1 &&
      placed.get(`${directories[nearest]}/${ref.name}`).version === ref.version
    ) {
      continue;
    }
    const target = `${directories[nearest === -1 ? directories.length - 1 : nearest - 1]}/${ref.name}`;
    placed.set(target, ref);
    const snapshot = snapshots[ref.key] ?? {};
    for (const [name, value] of Object.entries({
      ...snapshot.dependencies,
      ...snapshot.optionalDependencies,
    })) {
      queue.push({ from: target, ref: readSnapshotRef(name, value) });
    }
  }
  return placed;
}

/** Lists a snapshot's dependencies of one kind as `{ name: version }`, or `undefined` when none. */
function toVersionMap(dependencies) {
  const entries = Object.entries(dependencies ?? {}).map(([name, value]) => [
    name,
    readSnapshotRef(name, value).version,
  ]);
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}

/**
 * Checks every edge resolves to the version it names, and marks what only optional edges reach.
 *
 * @returns {Set<string>} the paths a required edge reaches from the root
 * @throws {Error} when an edge would load another version
 */
function checkEdges(placed, snapshots, rootPaths) {
  const required = new Set();
  const queue = [...rootPaths];
  for (const [path, ref] of placed) {
    const snapshot = snapshots[ref.key] ?? {};
    for (const [name, value] of Object.entries({
      ...snapshot.dependencies,
      ...snapshot.optionalDependencies,
    })) {
      const resolved = resolveFrom(placed, path, name);
      if (
        resolved === undefined ||
        placed.get(resolved).version !== readSnapshotRef(name, value).version
      ) {
        throw new Error(`The toolchain lockfile's tree would load the wrong ${name} for ${path}.`);
      }
    }
  }
  while (queue.length > 0) {
    const path = queue.shift();
    if (required.has(path)) {
      continue;
    }
    required.add(path);
    const snapshot = snapshots[placed.get(path).key] ?? {};
    queue.push(
      ...Object.keys(snapshot.dependencies ?? {}).map((name) => resolveFrom(placed, path, name)),
    );
  }
  return required;
}

/**
 * Builds a project's `package.json` and npm lockfile from `pnpm-lock.yaml`: the action's check
 * toolchain, and the published CLI's shrinkwrap (release 0.1, D-4).
 *
 * @param {string} repositoryRoot the repository root
 * @param {import('./toolchain-lockfile.mjs').IToolchainProjectOptions} options the project's name,
 *   version, privacy and the root importer packages it installs
 * @returns {import('./toolchain-lockfile.mjs').IToolchainProject} both files' contents
 * @throws {Error} when the root importer lacks a toolchain package, a version cannot be pinned, a
 *   package has no integrity, or the tree would load a wrong version
 */
export function buildToolchainProject(repositoryRoot, options) {
  const { name, version, isPrivate, packageNames } = options;
  const lockfile = parse(readFileSync(join(repositoryRoot, 'pnpm-lock.yaml'), 'utf8'));
  const importer = lockfile.importers['.'];
  const roots = packageNames.map((name) => {
    const entry = importer.devDependencies?.[name] ?? importer.dependencies?.[name];
    if (entry === undefined) {
      throw new Error(
        `pnpm-lock.yaml's root importer has no ${name}, a package this project installs.`,
      );
    }
    return readSnapshotRef(name, String(entry.version));
  });
  const placed = placeClosure(lockfile.snapshots, roots);
  const required = checkEdges(
    placed,
    lockfile.snapshots,
    roots.map(({ name }) => `node_modules/${name}`),
  );
  const dependencies = Object.fromEntries(roots.map(({ name, version }) => [name, version]));
  const packages = { '': { name, version, dependencies } };
  for (const path of [...placed.keys()].sort()) {
    const ref = placed.get(path);
    const metadata = lockfile.packages[`${ref.name}@${ref.version}`];
    const integrity = metadata?.resolution?.integrity;
    if (integrity === undefined) {
      throw new Error(`pnpm-lock.yaml has no integrity for ${ref.name}@${ref.version}.`);
    }
    const snapshot = lockfile.snapshots[ref.key] ?? {};
    packages[path] = {
      version: ref.version,
      integrity,
      ...(required.has(path) ? {} : { optional: true }),
      ...(toVersionMap(snapshot.dependencies) === undefined
        ? {}
        : { dependencies: toVersionMap(snapshot.dependencies) }),
      ...(toVersionMap(snapshot.optionalDependencies) === undefined
        ? {}
        : { optionalDependencies: toVersionMap(snapshot.optionalDependencies) }),
      ...(metadata.os === undefined ? {} : { os: metadata.os }),
      ...(metadata.cpu === undefined ? {} : { cpu: metadata.cpu }),
    };
  }
  return {
    packageJson: { name, version, ...(isPrivate ? { private: true } : {}), dependencies },
    packageLock: {
      name,
      version,
      lockfileVersion: 3,
      requires: true,
      packages,
    },
  };
}
