import {
  childProcessKillGraceMs,
  ChildProcessService,
  createStainlexCore,
  CryptoRandom,
  EnvService,
  SystemClock,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { SpecBranchService } from '@stainlex/repo';

import {
  createMergeModeRunner,
  createPreviewModeRunner,
  createReleaseModeParts,
} from './action.module.js';
import { ActionMode } from './enums/action-mode.enum.js';
import type { IActionModeRunner } from './interfaces/i-action-mode-runner.js';
import { ActionInputService } from './services/action-input.service.js';
import { ActionProgramService } from './services/action-program.service.js';
import { ActionReporterService } from './services/action-reporter.service.js';
import { BuildModeService } from './services/build-mode.service.js';
import { CommentModeService } from './services/comment-mode.service.js';
import { CommitMessageBlockService } from './services/commit-message-block.service.js';
import { PreviewCommentRendererService } from './services/preview-comment-renderer.service.js';
import { PushModeService } from './services/push-mode.service.js';
import { ReleaseModeService } from './services/release-mode.service.js';
import { SyncModeService } from './services/sync-mode.service.js';

// The action's entry point, bundled into `dist/main.mjs`. Each sub-action's `index.mjs` imports it,
// so `process.argv[1]` is that file and its directory names the mode. Each mode's runner is wired
// here by its task (M6 586 to 592); a mode not yet wired is refused.
// `process.exitCode` rather than `process.exit()`, so the output is flushed before the process ends.
const diagnosticsModule = createDiagnosticsModule();
const envService = new EnvService();
const stainlexCore = createStainlexCore({ clock: new SystemClock(), random: new CryptoRandom() });
const actionInputService = new ActionInputService();
const buildModeService = new BuildModeService(stainlexCore, process.cwd(), actionInputService);
// `push` hands a merged, previewed pull request to the same `merge` the standalone sub-action runs.
const mergeModeService = createMergeModeRunner(stainlexCore, actionInputService, process.cwd());
const modeRunners = new Map<ActionMode, IActionModeRunner>([
  [ActionMode.build, buildModeService],
  [ActionMode.push, new PushModeService(actionInputService, buildModeService, mergeModeService)],
  [
    ActionMode.sync,
    new SyncModeService(
      new SpecBranchService(new ChildProcessService(envService, childProcessKillGraceMs), 'git'),
      process.cwd(),
      actionInputService,
    ),
  ],
  [ActionMode.preview, createPreviewModeRunner(stainlexCore, actionInputService)],
  [ActionMode.merge, mergeModeService],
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
