import { join } from 'node:path';

import { checkCommandTimeoutMs, ToolchainService } from '@stainlex/core';
import type { ParityRunnerService } from '@stainlex/migrate';
import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

import type { IGoModuleFile, IGoModuleVersion } from './interfaces/i-go-module-file.js';
import type { IPreviewParityTarget } from './interfaces/i-preview-parity-target.js';
import {
  childProcessService,
  createParityRunner,
  envService,
  repositoryRoot,
} from './parity-run-support.js';
import { resolveGoEnvironment } from '../../tools/lib/go-environment.mjs';

/**
 * The variables every Go command of the Go proof runs with: the seeded module cache and its file
 * proxy, no checksum database, `-mod=mod` and no workspace (`tools/seeds/go-environment.json`, the
 * one source the Go seed and the conformance driver read too), no toolchain download, no user
 * `go env -w` file (`GOENV=off`, as the Go merge check has it), and no private-module patterns that
 * would send a module past the proxy (`GOPRIVATE`, `GONOPROXY` and `GONOSUMDB` empty).
 */
const offlineGoEnvironment: Readonly<Record<string, string>> = {
  ...resolveGoEnvironment(repositoryRoot),
  GOTOOLCHAIN: 'local',
  GOENV: 'off',
  GOPRIVATE: '',
  GONOPROXY: '',
  GONOSUMDB: '',
};

/**
 * Runs each command as `childProcessService` does, with the offline Go variables beneath the
 * request's own, so no `go` command the parity runner starts (vet, test, the surface reader) ever
 * reaches a module proxy on the network: a module the seed does not hold fails the command instead.
 *
 * @remarks
 * The production Go suite (`paritySuites`) and the compile check send no Go variables, so they run
 * with the user's own Go environment; the proof may use no network (`go test` would otherwise fetch
 * a baseline's unseeded modules), so it sets them here, on the one seam the module parts offer.
 */
class OfflineGoProcessRunner implements IProcessRunner {
  /**
   * Runs one child process with the offline Go variables beneath its own.
   *
   * @param request - the executable, its arguments, directory, environment, time limit and output
   *   cap; a variable it sets wins over the offline one.
   * @returns how it ended, as `childProcessService` reports it.
   */
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    return childProcessService.run({
      ...request,
      environment: { ...offlineGoEnvironment, ...request.environment },
    });
  }
}

/** Runs every `go` command of the Go proof on the offline Go environment. */
const offlineGoProcessRunner = new OfflineGoProcessRunner();

/** The parity runner on production's toolchains and the offline Go environment. */
const goParityRunner = createParityRunner(new ToolchainService(envService), offlineGoProcessRunner);

/** The most characters kept of a `go mod edit` command's output: a `go.mod` printed as JSON. */
const goModuleEditOutputLimitChars = 1_000_000;

/**
 * Runs `go mod edit` in a module, offline (it reads and writes only `go.mod`).
 *
 * @param moduleDirectory - the module's root.
 * @param flags - the edit's flags, for example `-json`.
 * @returns what it printed to stdout.
 * @throws Error when it does not exit 0, with its output.
 */
async function runGoModuleEdit(moduleDirectory: string, flags: readonly string[]): Promise<string> {
  const outcome = await offlineGoProcessRunner.run({
    command: 'go',
    args: ['mod', 'edit', ...flags],
    cwd: moduleDirectory,
    environment: {},
    timeoutMs: checkCommandTimeoutMs,
    outputLimitChars: goModuleEditOutputLimitChars,
    isEnvironmentIsolated: false,
  });
  if (outcome.exitCode !== 0) {
    throw new Error(
      `go mod edit failed in ${moduleDirectory}: ${outcome.spawnError ?? outcome.output}`,
    );
  }
  return outcome.stdout;
}

/**
 * Reads a module's `go.mod` as `go mod edit -json` prints it (`go help mod edit`).
 *
 * @param moduleDirectory - the module's root.
 * @returns its `require` and `replace` lines.
 */
async function readGoModule(moduleDirectory: string): Promise<IGoModuleFile> {
  return JSON.parse(await runGoModuleEdit(moduleDirectory, ['-json'])) as IGoModuleFile;
}

/**
 * Spells a module, and its version when it has one, as `go mod edit -replace` takes it.
 *
 * @param module - the module.
 * @returns `path@version`, or the path alone.
 */
function toModuleArgument({ Path, Version }: IGoModuleVersion): string {
  return Version === undefined ? Path : `${Path}@${Version}`;
}

/**
 * Carries into the new SDK's `go.mod` the baseline `go.mod`'s `require` lines for modules the new
 * `go.mod` does not require, and its `replace` lines for modules the new `go.mod` does not replace,
 * as the custom code laid in `lib/` builds with them.
 *
 * @remarks
 * - Stainless merges a user's own `go.mod` edits rather than overwriting them: its custom-code merge
 *   runs over every file the user edited (repo-and-release, "Custom-code merge algorithm" [CC]), the
 *   Go page names a user's `replace` in `go.mod` that survives (targets/go.md, [CC]), `go.mod` is no
 *   generator-immune path (K's CONTRIBUTING.md, go-output-observed-v1 part 1), and only the pins
 *   with their own hand-written code require modules no spec implies (H: go-containerregistry,
 *   gorilla/websocket and a `replace` of docker/cli, H go.mod@8dd4897; A and P their cloud SDKs; K,
 *   L and O none). So this is the parity route's model of `adopt`'s merge, not a generator rule: the
 *   writer never adds these lines.
 * - Which baseline lines a user wrote cannot be told without the generated `go.mod` they were made
 *   against, which no pin holds, so every line the new `go.mod` lacks is carried; that reading is
 *   UNCONFIRMED against a real three-way merge. A module both files require keeps the new
 *   `go.mod`'s version: the generator owns it.
 * - `go mod edit -require` writes no `// indirect` marker; Go reads the version the same either way.
 * - Nothing is edited when nothing is missing (O's `go.mod` requires nothing the new one lacks).
 *
 * @param baselineDirectory - the baseline repository.
 * @param headDirectory - the new SDK, with `lib/` laid.
 * @returns the `go mod edit` flags applied, requirements first, each in the baseline's order.
 */
export async function carryGoModuleRequirements(
  baselineDirectory: string,
  headDirectory: string,
): Promise<readonly string[]> {
  const [baseline, head] = await Promise.all([
    readGoModule(baselineDirectory),
    readGoModule(headDirectory),
  ]);
  const requiredPaths = new Set((head.Require ?? []).map(({ Path }) => Path));
  const replacedPaths = new Set((head.Replace ?? []).map(({ Old }) => Old.Path));
  const flags = [
    ...(baseline.Require ?? [])
      .filter(({ Path }) => !requiredPaths.has(Path))
      .map(({ Path, Version }) => `-require=${Path}@${Version}`),
    ...(baseline.Replace ?? [])
      .filter(({ Old }) => !replacedPaths.has(Old.Path))
      .map(({ Old, New }) => `-replace=${toModuleArgument(Old)}=${toModuleArgument(New)}`),
  ];
  if (flags.length > 0) {
    await runGoModuleEdit(headDirectory, flags);
  }
  return flags;
}

/**
 * The Go parity proof's target (M7 task 635): results in `test/parity/results/go/`, the pinned tree
 * taken whole as the baseline, its `lib/` laid over the new SDK as custom code, and the runner on
 * the offline Go environment.
 *
 * @remarks
 * `lib/` is the directory the generator never modifies (K's CONTRIBUTING.md@4b86a0d,
 * go-output-observed-v1, "Generator-immune directories"); hypeman-go's is hand-written (H:lib/cp.go
 * @8dd4897), so the parity route lays it over the new SDK as `adopt` keeps custom code (P5; task 639's
 * ruling, mirroring 633's TypeScript route). K's other such directory, `examples/`, is in no Go
 * baseline the proof copies (each takes only the paths its `reference.json` pins).
 */
export const goParityTarget: IPreviewParityTarget = {
  targetKey: 'go',
  resultsDirectory: join(repositoryRoot, 'test/parity/results/go'),
  scratchRoot: join(repositoryRoot, 'test/parity/.tmp/m7-go'),
  excludedBaselineNames: [],
  customCodeDirectories: ['lib'],
  carryCustomCodeRequirements: carryGoModuleRequirements,
  createParityRunner: (): Promise<ParityRunnerService> => Promise.resolve(goParityRunner),
};
