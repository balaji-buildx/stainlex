import { chmod, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { IChildProcessOutcome } from '@stainlex/writer-kit';

import {
  defaultNpmRegistry,
  denoLibraryRefusalMarkers,
  denoRegistryRecordName,
  denoSetupMarkerName,
} from '../constants/deno-setup.constant.js';
import type { IDenoPins } from '../interfaces/i-deno-pins.js';
import type { IDenoSetupTarget } from '../interfaces/i-deno-setup-target.js';
import type { INpmPackageKey } from '../interfaces/i-npm-package-key.js';

/**
 * Tells whether every directory the setup fills holds a marker with its key.
 *
 * @param target - the directories and the key.
 * @returns `true` when the binary's marker, and the `DENO_DIR`'s unless binary-only, hold the key; a marker that
 *   cannot be read counts as missing.
 */
export async function isSetUp(target: IDenoSetupTarget): Promise<boolean> {
  const directories = [target.binaryDirectory, target.denoDirectory].filter(
    (directory): directory is string => directory !== null,
  );
  const markers = await Promise.all(
    directories.map((directory) =>
      readFile(join(directory, denoSetupMarkerName), 'utf8').catch(() => null),
    ),
  );
  return markers.every((marker) => marker === target.setupKey);
}

/**
 * Finds a directory setup would replace that it did not set up, so it is refused rather than deleted: one that exists,
 * holds no {@link denoSetupMarkerName}, and holds anything but what setup itself puts there (the executable in the
 * binary directory; nothing in the `DENO_DIR`, whose fresh copy is renamed in whole).
 *
 * @param target - the binary directory and the `DENO_DIR`.
 * @returns the first such directory, or `null` when every one is missing, empty, marked, or holds only setup's own
 *   executable (left by an earlier setup that stopped before its marker).
 */
export async function findForeignDirectory(target: IDenoSetupTarget): Promise<string | null> {
  if (await isForeignDirectory(target.binaryDirectory, [basename(target.denoPath)])) {
    return target.binaryDirectory;
  }
  if (target.denoDirectory !== null && (await isForeignDirectory(target.denoDirectory, []))) {
    return target.denoDirectory;
  }
  return null;
}

/**
 * Tells whether setup must refuse to replace a path: it exists and is not a directory setup can vouch for.
 *
 * @param directory - the directory setup would replace.
 * @param ownEntries - the names setup itself writes there before its marker.
 * @returns `false` only for a missing path (`ENOENT`), or a directory that holds the marker or nothing but
 *   `ownEntries`; `true` for any other directory and for a path that cannot be read as one (a regular file,
 *   `ENOTDIR`; no permission, `EACCES`), which `replaceDirectory` would otherwise delete.
 */
async function isForeignDirectory(
  directory: string,
  ownEntries: readonly string[],
): Promise<boolean> {
  let entries: string[];
  try {
    entries = await readdir(directory);
  } catch (error) {
    return !(error instanceof Error && 'code' in error && error.code === 'ENOENT');
  }
  return (
    !entries.includes(denoSetupMarkerName) && entries.some((entry) => !ownEntries.includes(entry))
  );
}

/**
 * Writes each filled directory's marker, the last write of a setup, so only a finished setup is trusted. Just before
 * the `DENO_DIR`'s marker it records the registry the libraries were cached against ({@link denoRegistryRecordName}),
 * without credentials ({@link toRegistryRecord}), which the script sandbox reads back.
 *
 * @param target - the directories, the registry and the key.
 * @returns once the binary's marker, and the `DENO_DIR`'s record and marker unless binary-only, are written.
 */
export async function writeMarkers(target: IDenoSetupTarget): Promise<void> {
  await writeFile(join(target.binaryDirectory, denoSetupMarkerName), target.setupKey);
  if (target.denoDirectory !== null) {
    const record = toRegistryRecord(target.npmRegistry);
    await writeFile(join(target.denoDirectory, denoRegistryRecordName), record);
    await writeFile(join(target.denoDirectory, denoSetupMarkerName), target.setupKey);
  }
}

/**
 * Maps a registry to the form `deno cache` fetches the script libraries from, which setup, the seed and the record
 * share: the trailing slash goes on the URL's path, so a query or a fragment stays intact after it.
 *
 * @param registry - `NPM_CONFIG_REGISTRY` as core's `EnvService.resolveNpmRegistry` reads it, or `null` when unset.
 * @returns that registry, or {@link defaultNpmRegistry} for `null`, its path ending in a slash. A text that is not a
 *   URL is returned with a slash appended, unparsed, for setup to refuse as `Monitor/DenoSetupFailed` and the seed to
 *   throw on; mapping never throws.
 */
export function toNpmRegistryUrl(registry: string | null): string {
  const chosen = registry ?? defaultNpmRegistry;
  if (!URL.canParse(chosen)) {
    return chosen.endsWith('/') ? chosen : `${chosen}/`;
  }
  const url = new URL(chosen);
  if (!url.pathname.endsWith('/')) {
    url.pathname = `${url.pathname}/`;
  }
  return url.href;
}

/**
 * Refuses a registry that is not a URL, before anything is fetched: Deno falls back to npm's own registry for one it
 * cannot parse (checked on 2.9.8), so the setting would otherwise be ignored silently (P1).
 *
 * @param target - the registry {@link toNpmRegistryUrl} gave, and whether the libraries are cached at all.
 * @param registry - the registry as the environment gave it, for the message.
 * @returns `Monitor/DenoSetupFailed` naming the registry, or `null` for a URL or a binary-only setup, which reads none.
 */
export function toRegistryRefusal(
  target: IDenoSetupTarget,
  registry: string | null,
): IDiagnostic | null {
  if (target.denoDirectory === null || URL.canParse(target.npmRegistry)) {
    return null;
  }
  return toError(
    'Monitor/DenoSetupFailed',
    `NPM_CONFIG_REGISTRY ${JSON.stringify(registry)} is not a URL; nothing was fetched.`,
  );
}

/**
 * Maps the registry `deno cache` fetched from to what {@link denoRegistryRecordName} holds: no user name, password,
 * query or fragment, so no credential is written into the `DENO_DIR` that the Lambda layer and the image ship. Deno
 * files packages by the registry's host and path only (checked on Deno 2.9.8: a cache filled through
 * `http://user:secret@host/?token=…` is found with `http://host/`), so the record still names the same cache.
 *
 * @param registry - the registry {@link toNpmRegistryUrl} gave, which `deno cache` has already accepted.
 * @returns the scheme, host and path, the path ending in a slash.
 */
export function toRegistryRecord(registry: string): string {
  const url = new URL(registry);
  const path = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  return `${url.protocol}//${url.host}${path}`;
}

/**
 * Reads the mirror a `DENO_DIR`'s libraries were cached against, from its {@link denoRegistryRecordName}. Deno files
 * npm packages under the registry's host, so a script run offline must name the same registry to find them.
 *
 * @param denoDirectory - the `DENO_DIR`.
 * @returns the recorded registry, or `null` when it is {@link defaultNpmRegistry} or there is no record (a cache from
 *   before the record, taken to be npm's own).
 * @throws the read error when the record exists but cannot be read.
 */
export async function readRecordedMirror(denoDirectory: string): Promise<string | null> {
  let registry: string;
  try {
    registry = (await readFile(join(denoDirectory, denoRegistryRecordName), 'utf8')).trim();
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
  return registry === defaultNpmRegistry ? null : registry;
}

/**
 * Writes the executable into a temporary directory beside its own, then renames that into place.
 *
 * @param target - the binary directory and the executable's path.
 * @param executable - the executable's bytes, already checked.
 * @returns once the executable is in place, with no marker yet.
 */
export async function placeExecutable(
  target: IDenoSetupTarget,
  executable: Uint8Array,
): Promise<void> {
  await mkdir(dirname(target.binaryDirectory), { recursive: true });
  const temporaryDirectory = await mkdtemp(`${target.binaryDirectory}.tmp-`);
  try {
    const temporaryPath = join(temporaryDirectory, basename(target.denoPath));
    await writeFile(temporaryPath, executable);
    await chmod(temporaryPath, 0o755);
    await replaceDirectory(temporaryDirectory, target.binaryDirectory);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

/**
 * Replaces a directory with another beside it: the old one is removed, then the new one renamed onto its name.
 *
 * @param source - the filled directory, on the same volume.
 * @param destination - the directory to replace.
 * @returns once `source` is at `destination`.
 */
export async function replaceDirectory(source: string, destination: string): Promise<void> {
  await rm(destination, { recursive: true, force: true });
  await rename(source, destination);
}

/**
 * Lists the registry URLs a frozen `deno cache` fetches with the full lock (spike 1110): the packument of each
 * library, then the tarball of every package in the lock.
 *
 * @param pins - the libraries and the lock.
 * @param registry - the registry, with a trailing slash.
 * @returns the URLs, in that order. UNCONFIRMED for a scoped package, which the pins do not hold.
 */
export function listRegistryUrls(pins: IDenoPins, registry: string): string[] {
  const packuments = Object.keys(pins.lock.specifiers).map(
    (specifier) => `${registry}${splitPackageKey(specifier.replace(/^npm:/u, '')).name}`,
  );
  const tarballs = Object.keys(pins.lock.npm).map((key) => {
    const { name, version } = splitPackageKey(key);
    return `${registry}${name}/-/${name.slice(name.lastIndexOf('/') + 1)}-${version}.tgz`;
  });
  return [...packuments, ...tarballs];
}

/**
 * Splits a `name@version` key at its last `@`, so a scoped name keeps its own.
 *
 * @param key - such as `chai@4.3.8` or `@scope/name@1.0.0`.
 * @returns the name and the version.
 */
function splitPackageKey(key: string): INpmPackageKey {
  const at = key.lastIndexOf('@');
  return { name: key.slice(0, at), version: key.slice(at + 1) };
}

/**
 * Reads how `deno cache` ended.
 *
 * @param outcome - the process's exit and output.
 * @returns `null` on exit `0`; `Monitor/DenoLibraryMismatch` when the frozen cache refused the lock (a tarball
 *   checksum, a package the lock lacks, a missing dependency entry); otherwise `Monitor/DenoSetupFailed` naming why
 *   it did not start, its time limit, or its exit and first stderr line.
 */
export function toCacheRefusal(outcome: IChildProcessOutcome): IDiagnostic | null {
  const { spawnError, timedOut, exitCode, signal, stderr } = outcome;
  if (spawnError !== null) {
    return toError('Monitor/DenoSetupFailed', `deno cache did not start: ${spawnError}`);
  }
  if (timedOut) {
    return toError('Monitor/DenoSetupFailed', 'deno cache ran past its time limit.');
  }
  if (exitCode === 0) {
    return null;
  }
  const lines = stderr.split('\n').map((line) => line.trim());
  const refusal = lines.find((line) =>
    denoLibraryRefusalMarkers.some((marker) => line.includes(marker)),
  );
  if (refusal !== undefined) {
    return toError('Monitor/DenoLibraryMismatch', `deno cache refused the pinned lock: ${refusal}`);
  }
  const firstLine = lines.find((line) => line !== '') ?? 'no output';
  return toError(
    'Monitor/DenoSetupFailed',
    `deno cache exited with ${String(exitCode ?? signal)}: ${firstLine}`,
  );
}

/**
 * Builds a setup Error with no location.
 *
 * @param code - one of the four `Monitor/Deno*` codes.
 * @param message - one sentence naming the URL, the hashes or the exit.
 * @returns the diagnostic.
 */
export function toError(code: string, message: string): IDiagnostic {
  return {
    code,
    severity: DiagnosticSeverity.error,
    message,
    location: { spec: null, config: null, surface: null },
    target: null,
    fix: null,
  };
}
