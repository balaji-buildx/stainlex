import type { IWorkspace } from '@stainlex/config';

import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IBuildRun } from '../interfaces/i-build-run.js';
import type { ILintWithInputs } from '../interfaces/i-lint-with-inputs.js';

/**
 * Tracks the local files a run reads, for `lint --watch` to watch next.
 *
 * @remarks
 * The spec loader appends the spec files itself, through the run's `inputPaths` sink, before it
 * reads each one; this service adds what discovery read and hands the list out with the outcome.
 */
export class BuildInputService {
  /**
   * Records the files discovery read: the workspace file, when there is one, and the config.
   *
   * @param workspace - the discovered workspace.
   * @param run - the run whose inputs grow.
   */
  recordWorkspace(workspace: IWorkspace, run: IBuildRun): void {
    if (workspace.workspaceFilePath !== null) {
      run.inputPaths.push(workspace.workspaceFilePath);
    }
    run.inputPaths.push(workspace.configPath);
    run.configPath = workspace.configPath;
  }

  /**
   * Pairs a `lint` outcome with the files the run read.
   *
   * @param outcome - how the run ended.
   * @param run - the run.
   * @returns the outcome, the files read without repeats, sorted, and whether that is every input.
   */
  toLintWithInputs(outcome: IBuildOutcome, run: IBuildRun): ILintWithInputs {
    return {
      outcome,
      inputPaths: [...new Set(run.inputPaths)].sort(),
      areInputPathsComplete: run.areInputPathsComplete,
      rootDirectory: run.pathScope.rootDirectory,
      configPath: run.configPath,
    };
  }
}
