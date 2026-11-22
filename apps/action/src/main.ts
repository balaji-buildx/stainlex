import { fileURLToPath } from 'node:url';

import {
  childProcessKillGraceMs,
  ChildProcessService,
  createStainlexCore,
  CryptoRandom,
  EnvService,
  SystemClock,
  ToolchainService,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { SpecBranchService } from '@stainlex/repo';

import {
  createMergeModeRunner,
  createPreviewModeRunner,
  createReleaseModeParts,
} from './action.module.js';
import { checkToolchainProjectDirectoryName } from './constants/check-toolchain.constant.js';
import { ActionMode } from './enums/action-mode.enum.js';
import type { IActionModeRunner } from './interfaces/i-action-mode-runner.js';
import { ActionInputService } from './services/action-input.service.js';
import { ActionProgramService } from './services/action-program.service.js';
import { ActionReporterService } from './services/action-reporter.service.js';
import { BuildModeService } from './services/build-mode.service.js';
import { CheckToolchainInstallService } from './services/check-toolchain-install.service.js';
import { CommentModeService } from './services/comment-mode.service.js';
import { CommitMessageBlockService } from './services/commit-message-block.service.js';
import { PreviewCommentRendererService } from './services/preview-comment-renderer.service.js';
import { PushModeService } from './services/push-mode.service.js';
import { ReleaseModeService } from './services/release-mode.service.js';
import { SyncModeService } from './services/sync-mode.service.js';

// The action's entry point, bundled into `dist/main.mjs`. Each sub-action's `index.mjs` imports it,
// so `process.argv[1]` is that file and its directory names the mode. Each mode's runner is wired
// here by its task (M6 586 to 592); a mode not yet wired is refused. The modes that run the lint and
// test steps first make the check toolchain available (M6 task 596): the bundle's npm project sits
// beside `dist/main.mjs`, and a run from source has none.
// `process.exitCode` rather than `process.exit()`, so the output is flushed before the process ends.
const diagnosticsModule = createDiagnosticsModule();
const envService = new EnvService();
const stainlexCore = createStainlexCore({ clock: new SystemClock(), random: new CryptoRandom() });
const actionInputService = new ActionInputService();
const buildModeService = new BuildModeService(stainlexCore, process.cwd(), actionInputService);
// `push` hands a merged, previewed pull request to the same `merge` the standalone sub-action runs.
const mergeModeService = createMergeModeRunner(stainlexCore, actionInputService, process.cwd());
const childProcessService = new ChildProcessService(envService, childProcessKillGraceMs);
const toolchainInstall = new CheckToolchainInstallService(
  envService,
  childProcessService,
  new ToolchainService(envService),
  fileURLToPath(new URL(checkToolchainProjectDirectoryName, import.meta.url)),
);
const modeRunners = new Map<ActionMode, IActionModeRunner>([
  [ActionMode.build, toolchainInstall.withToolchain(buildModeService)],
  [
    ActionMode.push,
    toolchainInstall.withToolchain(
      new PushModeService(actionInputService, buildModeService, mergeModeService),
    ),
  ],
  [
    ActionMode.sync,
    new SyncModeService(
      new SpecBranchService(childProcessService, 'git'),
      process.cwd(),
      actionInputService,
    ),
  ],
  [
    ActionMode.preview,
    toolchainInstall.withToolchain(createPreviewModeRunner(stainlexCore, actionInputService)),
  ],
  [ActionMode.merge, toolchainInstall.withToolchain(mergeModeService)],
  [
    ActionMode.comment,
    new CommentModeService(
      actionInputService,
      new PreviewCommentRendererService(new CommitMessageBlockService()),
    ),
  ],
  [
    ActionMode.release,
    new ReleaseModeService(createReleaseModeParts(actionInputService, process.cwd())),
  ],
]);
const actionProgramService = new ActionProgramService(
  actionInputService,
  diagnosticsModule,
  new ActionReporterService(diagnosticsModule.diagnosticJsonService),
  modeRunners,
);
process.exitCode = await actionProgramService.run(
  process.argv[1] ?? '',
  envService.resolveProcessEnvironment(),
);
