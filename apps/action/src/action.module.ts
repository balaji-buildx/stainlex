import { createConfigModule } from '@stainlex/config';
import {
  ChildProcessService,
  childProcessKillGraceMs,
  DiagnosticsDeltaService,
  DiffReportService,
  EnvService,
  type IStainlexCore,
  SystemClock,
  ToolchainService,
} from '@stainlex/core';
import {
  createDiagnosticsModule,
  DiagnosticSuppressionService,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import {
  ChangelogWriterService,
  CommitMessageService,
  ConventionalCommitService,
  ExtraFilesUpdaterService,
  ReleaseConfigService,
  ReleaseJsonService,
  ReleaseBreakDetectionService,
  ReleaseManifestService,
  ReleaseTitleService,
  VersionRulesService,
} from '@stainlex/release';
import {
  BranchFilesService,
  GeneratedBranchService,
  GitBranchService,
  GitCommitReaderService,
  GithubGitHost,
  GitRepositoryService,
  GitTagService,
} from '@stainlex/repo';
import { YamlSourceService } from '@stainlex/source-positions';
import {
  BreakingClassifierService,
  GoCompatibilityRules,
  GoSurfaceReader,
  PythonCompatibilityRules,
  PythonSurfaceReader,
  SurfaceDiffService,
  TypeScriptCompatibilityRules,
  TypeScriptSurfaceReader,
} from '@stainlex/surface';

import type { IActionModeRunner } from './interfaces/i-action-mode-runner.js';
import type { IMergeModeParts } from './interfaces/i-merge-mode-parts.js';
import type { IReleaseModeParts } from './interfaces/i-release-mode-parts.js';
import type { ActionInputService } from './services/action-input.service.js';
import { ArtefactPackService } from './services/artefact-pack.service.js';
import { CommitMessageBlockService } from './services/commit-message-block.service.js';
import { GitlabPreviewNoteService } from './services/gitlab-preview-note.service.js';
import { MergeModeService } from './services/merge-mode.service.js';
import { PreviewCommentRendererService } from './services/preview-comment-renderer.service.js';
import { PreviewCommentService } from './services/preview-comment.service.js';
import { PreviewModeService } from './services/preview-mode.service.js';
import { ReleaseBreakFinderService } from './services/release-break-finder.service.js';
import { ReleaseTargetService } from './services/release-target.service.js';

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

/**
 * Wires the release PR's break detection (F41, F38; task 578's `ReleaseBreakDetectionService`): the
 * surface readers and compatibility rules `stainlex diff --breaking` uses, for TypeScript, Python
 * and Go. Any other target has no reader, so release mode raises `Breaking/DetectionNotRun` for it.
 *
 * @param childProcessService - runs the Python and Go readers' tools.
 * @param gitRepositoryService - writes each revision's tree out.
 * @returns the finder.
 */
function createReleaseBreakFinder(
  childProcessService: ChildProcessService,
  gitRepositoryService: GitRepositoryService,
): ReleaseBreakFinderService {
  const toolchain = new ToolchainService(new EnvService());
  const detection = new ReleaseBreakDetectionService(
    gitRepositoryService,
    new BreakingClassifierService(new SurfaceDiffService(), [
      new TypeScriptCompatibilityRules(),
      new PythonCompatibilityRules(),
      new GoCompatibilityRules(),
    ]),
    new DiagnosticSuppressionService(diagnosticCatalogue),
  );
  return new ReleaseBreakFinderService(detection, [
    new TypeScriptSurfaceReader(),
    new PythonSurfaceReader(toolchain, childProcessService),
    new GoSurfaceReader(toolchain, childProcessService),
  ]);
}

/**
 * Wires what the `release` mode runs (F38, F40, M6 task 591): git, the config, the release rules and
 * the GitHub adapter. The mode itself is `new ReleaseModeService(parts)`.
 *
 * @param actionInputService - raises the Notes for set inputs and reads the forge settings.
 * @param repositoryPath - the SDK repository's checkout.
 * @returns the parts.
 */
export function createReleaseModeParts(
  actionInputService: ActionInputService,
  repositoryPath: string,
): IReleaseModeParts {
  const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs);
  const yamlSourceService = new YamlSourceService();
  const releaseJsonService = new ReleaseJsonService();
  const versions = new VersionRulesService();
  const gitRepositoryService = new GitRepositoryService(childProcessService, gitExecutable);
  return {
    repositoryPath,
    actionInputService,
    releaseTargetService: new ReleaseTargetService(
      createConfigModule(yamlSourceService),
      gitRepositoryService.pathHistory,
    ),
    diagnosticsModule: createDiagnosticsModule(),
    gitRepositoryService,
    gitBranchService: new GitBranchService(childProcessService, gitExecutable),
    branchFilesService: new BranchFilesService(childProcessService, gitExecutable),
    gitTagService: new GitTagService(childProcessService, gitExecutable),
    conventionalCommitService: new ConventionalCommitService(
      new GitCommitReaderService(childProcessService, gitExecutable),
    ),
    releaseConfigService: new ReleaseConfigService(releaseJsonService, yamlSourceService),
    releaseBreakFinder: createReleaseBreakFinder(childProcessService, gitRepositoryService),
    releasePullRequestParts: {
      versions,
      changelog: new ChangelogWriterService(new SystemClock()),
      manifests: new ReleaseManifestService(releaseJsonService),
      extraFiles: new ExtraFilesUpdaterService(releaseJsonService, yamlSourceService),
      titles: new ReleaseTitleService(versions),
    },
    createHost: (settings) => new GithubGitHost(settings),
  };
}

/**
 * Wires the `merge` mode (F40, M6 task 590).
 *
 * @param stainlexCore - the pipeline, which lists the targets, diffs for a computed message and
 *   builds with `--integrate --push`.
 * @param actionInputService - raises the Notes for set inputs the mode does not use, and connects
 *   to the forge.
 * @param startDirectory - the checkout the run starts in, at the merge commit.
 * @returns the mode, which runs standalone and takes push mode's hand-off.
 */
export function createMergeModeRunner(
  stainlexCore: IMergeModeParts['stainlexCore'],
  actionInputService: ActionInputService,
  startDirectory: string,
): MergeModeService {
  const { diagnosticJsonService } = createDiagnosticsModule();
  return new MergeModeService({
    stainlexCore,
    actionInputService,
    commitMessageBlockService: new CommitMessageBlockService(),
    previewCommentService: new PreviewCommentService(
      new DiagnosticsDeltaService(diagnosticJsonService),
      new DiffReportService(diagnosticJsonService),
      new CommitMessageService(),
    ),
    startDirectory,
  });
}
