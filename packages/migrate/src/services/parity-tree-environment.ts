import { readdir, stat } from 'node:fs/promises';
import { delimiter, isAbsolute, join, relative } from 'node:path';

import { ToolchainKind } from '@stainlex/writer-kit';

import {
  pythonImportGuardScript,
  pythonNonSdkPackages,
  pythonPathVariable,
  pythonSourceDirectory,
} from '../constants/parity-runner.constant.js';
import { ParityTestRunner } from '../enums/parity-test-runner.enum.js';
import { WireRecordingUnavailableException } from '../exceptions/wire-recording-unavailable.exception.js';
import type { IParityRunnerParts } from '../interfaces/i-parity-runner-parts.js';
import type { IParitySuite } from '../interfaces/i-parity-suite.js';
import type { IPythonImportRoot } from '../interfaces/i-python-import-root.js';

/** The parts the tree isolation runs its import guard with. */
type IsolationParts = Pick<
  IParityRunnerParts,
  'processRunner' | 'toolchain' | 'limits' | 'inheritedPythonPath'
>;

/**
 * Says whether a path is a directory.
 *
 * @param path - the path.
 * @returns `true` for a directory; `false` for a file or nothing.
 */
async function isDirectory(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isDirectory() ?? false;
}

/**
 * Lists the Python packages directly under a directory.
 *
 * @param directory - the directory.
 * @returns each subdirectory holding an `__init__.py`, outside {@link pythonNonSdkPackages}, sorted.
 */
async function listPythonPackages(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isDirectory() && !pythonNonSdkPackages.includes(entry.name))
    .map((entry) => entry.name);
  const markers = await Promise.all(
    candidates.map(
      async (name) =>
        (await stat(join(directory, name, '__init__.py')).catch(() => null))?.isFile() === true,
    ),
  );
  return candidates.filter((_name, index) => markers[index] === true).sort();
}

/**
 * Finds a Python SDK tree's import root: `src` when it holds a package (the src layout of every
 * pinned baseline), else the tree itself (a flat layout).
 *
 * @param directory - the tree.
 * @returns the import root and its packages.
 * @throws WireRecordingUnavailableException when the tree holds no package to import.
 */
export async function findPythonImportRoot(directory: string): Promise<IPythonImportRoot> {
  const sourceDirectory = join(directory, pythonSourceDirectory);
  const sourcePackages = (await isDirectory(sourceDirectory))
    ? await listPythonPackages(sourceDirectory)
    : [];
  if (sourcePackages.length > 0) {
    return { importRoot: sourceDirectory, packages: sourcePackages };
  }
  const packages = await listPythonPackages(directory);
  if (packages.length === 0) {
    throw new WireRecordingUnavailableException(
      'python',
      `no Python package was found under ${pythonSourceDirectory}/ or at the root of ${directory}, so its suite cannot be pinned to it`,
    );
  }
  return { importRoot: directory, packages };
}

/**
 * Says whether a path lies inside a directory.
 *
 * @param directory - the directory.
 * @param path - the path.
 * @returns `true` when it is the directory or below it.
 */
function isInside(directory: string, path: string): boolean {
  const fromDirectory = relative(directory, path);
  return !fromDirectory.startsWith('..') && !isAbsolute(fromDirectory);
}

/**
 * Runs the import guard in a tree and refuses a package that resolves anywhere else.
 *
 * @param parts - the runner, the toolchain and the limits.
 * @param directory - the tree.
 * @param root - its import root and packages.
 * @param environment - the variables the suite will run with.
 * @throws WireRecordingUnavailableException when the guard cannot run, a package cannot be
 *   imported, or one is imported from outside the tree.
 */
async function guardPythonImports(
  parts: IsolationParts,
  directory: string,
  root: IPythonImportRoot,
  environment: Readonly<Record<string, string>>,
): Promise<void> {
  const outcome = await parts.processRunner.run({
    command: parts.toolchain.resolve(ToolchainKind.python),
    args: ['-c', pythonImportGuardScript, ...root.packages],
    cwd: directory,
    environment,
    timeoutMs: parts.limits.timeoutMs,
    outputLimitChars: parts.limits.outputLimitChars,
    isEnvironmentIsolated: false,
  });
  if (outcome.spawnError !== null || outcome.timedOut || outcome.exitCode !== 0) {
    const reason = outcome.spawnError ?? `its import guard failed: ${outcome.output.trim()}`;
    throw new WireRecordingUnavailableException('python', reason);
  }
  const files = outcome.stdout.split('\n').map((line) => line.trim());
  root.packages.forEach((name, index) => {
    const file = files[index] ?? '';
    if (!isInside(directory, file)) {
      throw new WireRecordingUnavailableException(
        'python',
        `the suite would import ${name} from ${file}, outside the SDK tree ${directory}`,
      );
    }
  });
}

/**
 * Gives a tree's own variables for its suite run, so the suite exercises that tree's SDK and no
 * other: for pytest, `PYTHONPATH` with the tree's import root first, checked by an import guard;
 * for `go test`, none, since a Go module's tests build the module they are in.
 *
 * @param parts - the runner, the toolchain, the limits and the caller's own `PYTHONPATH`.
 * @param suite - the target's suite, whose runner and variables the guard runs with.
 * @param directory - the tree.
 * @returns the variables only this tree's run gets.
 * @throws WireRecordingUnavailableException when a Python tree's package cannot be pinned to it: a
 *   start-up failure, never a pass.
 */
export async function resolveTreeEnvironment(
  parts: IsolationParts,
  suite: IParitySuite,
  directory: string,
): Promise<Readonly<Record<string, string>>> {
  if (suite.testRunner === ParityTestRunner.goTest) {
    return {};
  }
  const root = await findPythonImportRoot(directory);
  const inherited = parts.inheritedPythonPath ?? '';
  const pythonPath =
    inherited === '' ? root.importRoot : `${root.importRoot}${delimiter}${inherited}`;
  const environment = { [pythonPathVariable]: pythonPath };
  await guardPythonImports(parts, directory, root, { ...suite.environment, ...environment });
  return environment;
}
