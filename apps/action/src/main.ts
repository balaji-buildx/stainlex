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

import { ActionMode } from './enums/action-mode.enum.js';
import type { IActionModeRunner } from './interfaces/i-action-mode-runner.js';
import { ActionInputService } from './services/action-input.service.js';
import { ActionProgramService } from './services/action-program.service.js';
import { ActionReporterService } from './services/action-reporter.service.js';
import { BuildModeService } from './services/build-mode.service.js';
import { SyncModeService } from './services/sync-mode.service.js';

// The action's entry point, bundled into `dist/main.mjs`. Each sub-action's `index.mjs` imports it,
// so `process.argv[1]` is that file and its directory names the mode. No mode runner has landed
// yet but `build` and `sync` (M6 tasks 587 to 591 add the rest), so every other mode is refused
// until its task wires it here.
// `process.exitCode` rather than `process.exit()`, so the output is flushed before the process ends.
const diagnosticsModule = createDiagnosticsModule();
const envService = new EnvService();
const modeRunners = new Map<ActionMode, IActionModeRunner>([
  [
    ActionMode.build,
    new BuildModeService(
      createStainlexCore({ clock: new SystemClock(), random: new CryptoRandom() }),
      process.cwd(),
    ),
  ],
  [
    ActionMode.sync,
    new SyncModeService(
      new SpecBranchService(new ChildProcessService(envService, childProcessKillGraceMs), 'git'),
      process.cwd(),
    ),
  ],
]);
const actionProgramService = new ActionProgramService(
  new ActionInputService(),
  diagnosticsModule,
  new ActionReporterService(diagnosticsModule.diagnosticJsonService),
  modeRunners,
);
process.exitCode = await actionProgramService.run(
  process.argv[1] ?? '',
  envService.resolveProcessEnvironment(),
);
