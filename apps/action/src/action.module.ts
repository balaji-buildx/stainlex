import {
  ChildProcessService,
  childProcessKillGraceMs,
  DiffReportService,
  EnvService,
  type IStainlexCore,
  ToolchainService,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { CommitMessageService } from '@stainlex/release';
import { GeneratedBranchService, GitBranchService, GitRepositoryService } from '@stainlex/repo';

import type { IActionModeRunner } from './interfaces/i-action-mode-runner.js';
import type { IMergeModeParts } from './interfaces/i-merge-mode-parts.js';
import type { ActionInputService } from './services/action-input.service.js';
import { ArtefactPackService } from './services/artefact-pack.service.js';
import { CommitMessageBlockService } from './services/commit-message-block.service.js';
import { MergeModeService } from './services/merge-mode.service.js';
import { PreviewCommentService } from './services/preview-comment.service.js';
import { PreviewModeService } from './services/preview-mode.service.js';

/** The git the action runs: `git` from `PATH`, as the pipeline's own git services do. */
const gitExecutable = 'git';

/**
 * Wires the `preview` mode (F40, M6 task 587).
 *
 * @param stainlexCore - the pipeline, which builds and diffs base and head.
 * @param actionInputService - raises the Notes for set inputs the mode does not use.
 * @returns the mode's runner.
 */
export function createPreviewModeRunner(
  stainlexCore: IStainlexCore,
  actionInputService: ActionInputService,
): IActionModeRunner {
  const envService = new EnvService();
  const childProcessService = new ChildProcessService(envService, childProcessKillGraceMs);
  const { diagnosticJsonService } = createDiagnosticsModule();
  const diffReportService = new DiffReportService(diagnosticJsonService);
  return new PreviewModeService({
    stainlexCore,
    actionInputService,
    diffReportService,
    previewCommentService: new PreviewCommentService(
      diagnosticJsonService,
      diffReportService,
      new CommitMessageService(),
    ),
    artefactPackService: new ArtefactPackService({
      childProcessService,
      toolchain: new ToolchainService(envService),
      gitBranchService: new GitBranchService(childProcessService, gitExecutable),
      gitRepositoryService: new GitRepositoryService(childProcessService, gitExecutable),
      generatedBranchService: new GeneratedBranchService(childProcessService, gitExecutable),
    }),
  });
}

/**
 * Wires the `merge` mode (F40, M6 task 590).
 *
 * @param stainlexCore - the pipeline, which lists the targets, diffs for a computed message and
 *   builds with `--integrate --push`.
 * @param actionInputService - raises the Notes for set inputs the mode does not use, and connects
 *   to the forge.
 * @param startDirectory - the checkout the run starts in, at the merge commit.
 * @returns the mode's runner.
 */
export function createMergeModeRunner(
  stainlexCore: IMergeModeParts['stainlexCore'],
  actionInputService: ActionInputService,
  startDirectory: string,
): IActionModeRunner {
  const { diagnosticJsonService } = createDiagnosticsModule();
  return new MergeModeService({
    stainlexCore,
    actionInputService,
    commitMessageBlockService: new CommitMessageBlockService(),
    previewCommentService: new PreviewCommentService(
      diagnosticJsonService,
      new DiffReportService(diagnosticJsonService),
      new CommitMessageService(),
    ),
    startDirectory,
  });
}
