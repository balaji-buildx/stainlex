import { join } from 'node:path';

import { ToolchainService } from '@stainlex/core';
import type { ParityRunnerService } from '@stainlex/migrate';
import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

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

/** The parity runner on production's toolchains and the offline Go environment. */
const goParityRunner = createParityRunner(
  new ToolchainService(envService),
  new OfflineGoProcessRunner(),
);

/**
 * The Go parity proof's target (M7 task 635): results in `test/parity/results/go/`, the pinned tree
 * taken whole as the baseline, and the runner on the offline Go environment.
 */
export const goParityTarget: IPreviewParityTarget = {
  targetKey: 'go',
  resultsDirectory: join(repositoryRoot, 'test/parity/results/go'),
  scratchRoot: join(repositoryRoot, 'test/parity/.tmp/m7-go'),
  excludedBaselineNames: [],
  createParityRunner: (): Promise<ParityRunnerService> => Promise.resolve(goParityRunner),
};
