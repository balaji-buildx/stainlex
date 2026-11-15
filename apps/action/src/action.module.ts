import {
  ChildProcessService,
  childProcessKillGraceMs,
  DiagnosticsDeltaService,
  DiffReportService,
  EnvService,
  type IStainlexCore,
  ToolchainService,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { CommitMessageService } from '@stainlex/release';
import { GeneratedBranchService, GitBranchService, GitRepositoryService } from '@stainlex/repo';

import type { IActionModeRunner } from './interfaces/i-action-mode-runner.js';
import type { ActionInputService } from './services/action-input.service.js';
import { ArtefactPackService } from './services/artefact-pack.service.js';
import { CommitMessageBlockService } from './services/commit-message-block.service.js';
import { GitlabPreviewNoteService } from './services/gitlab-preview-note.service.js';
import { PreviewCommentRendererService } from './services/preview-comment-renderer.service.js';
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
    gitlabPreviewNoteService: new GitlabPreviewNoteService(
      new PreviewCommentRendererService(new CommitMessageBlockService()),
    ),
    previewCommentService: new PreviewCommentService(
      new DiagnosticsDeltaService(diagnosticJsonService),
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
