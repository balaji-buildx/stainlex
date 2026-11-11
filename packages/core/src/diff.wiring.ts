import { createDiagnosticsModule } from '@stainlex/diagnostics';
import { GitRepositoryService } from '@stainlex/repo';
import { type ISdkModel, SdkModelDiffService } from '@stainlex/sdk-model';
import {
  BaselineCompileCheckService,
  BreakingClassifierService,
  GoCompatibilityRules,
  GoSurfaceReader,
  type IScratchConfigBuilder,
  type IScratchFile,
  goBaselineCheckCommands,
  PythonCompatibilityRules,
  PythonSurfaceReader,
  pythonBaselineCheckCommands,
  SurfaceDiffService,
  TypeScriptCompatibilityRules,
  TypeScriptSurfaceReader,
} from '@stainlex/surface';
import { type IToolCommand, type ITargetWriter, TargetCheckStep } from '@stainlex/writer-kit';

import { baselineCheckOutputLimitChars } from './constants/baseline-check-output-limit.constant.js';
import { checkCommandTimeoutMs } from './constants/check-command-timeout.constant.js';
import { defaultReleaseBranch } from './constants/default-release-branch.constant.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import type { BuildService } from './services/build.service.js';
import type { CheckCommandRunnerService } from './services/check-command-runner.service.js';
import type { ChildProcessService } from './services/child-process.service.js';
import { DiffSideBuildService } from './services/diff-side-build.service.js';
import { DiffSurfaceService } from './services/diff-surface.service.js';
import { DiffService } from './services/diff.service.js';
import { EnvService } from './services/env.service.js';
import { ToolchainService } from './services/toolchain.service.js';
import { WorkspaceRelativePathService } from './services/workspace-relative-path.service.js';

/**
 * What the composition root hands the diff wiring: the services it shares with the rest of the
 * pipeline.
 */
export interface IDiffWiring {
  /** Builds each side of the diff. */
  buildService: BuildService;
  /** Runs git, the readers' programs and the check commands, so `stop` and `kill` reach them. */
  childProcessService: ChildProcessService;
  /** Finds each target's installed toolchain packages, which its check-only configs name. */
  checkCommandRunnerService: CheckCommandRunnerService;
  /** The registered writers, whose lint step is their target's type-check. */
  writers: readonly ITargetWriter[];
}

/**
 * Binds `diff`: the side builds, the TypeScript, Python and Go readers and rules, the baseline
 * compile check and the SDK-model diff, with git and every reader program run through the one
 * child-process service (no other spawn path).
 *
 * @param wiring - the shared build, child-process, check-runner and writer services; the toolchain, the
 *   diagnostics module and the path service are stateless and made here.
 * @returns the pipeline method.
 * @remarks
 * - A target's check commands are its writer's lint step; Python and Go, whose baseline check parses
 *   its own output format, use the commands the surface package declares. Those win over a writer's.
 */
export function createDiffMethod(wiring: IDiffWiring): Pick<IStainlexCore, 'diff'> {
  const { childProcessService } = wiring;
  const toolchain = new ToolchainService(new EnvService());
  const git = new GitRepositoryService(childProcessService, 'git');
  const checkCommandsByTarget = new Map<string, readonly IToolCommand[]>([
    ...wiring.writers.map((writer): [string, readonly IToolCommand[]] => [
      writer.target,
      writer.checkCommands.filter(({ step }) => step === TargetCheckStep.lint),
    ]),
    ['python', pythonBaselineCheckCommands],
    ['go', goBaselineCheckCommands],
  ]);
  const diffService = new DiffService({
    diffSideBuildService: new DiffSideBuildService(wiring.buildService, git),
    diffSurfaceService: new DiffSurfaceService({
      readers: [
        new TypeScriptSurfaceReader(),
        new PythonSurfaceReader(toolchain, childProcessService),
        new GoSurfaceReader(toolchain, childProcessService),
      ],
      breakingClassifierService: new BreakingClassifierService(new SurfaceDiffService(), [
        new TypeScriptCompatibilityRules(),
        new PythonCompatibilityRules(),
        new GoCompatibilityRules(),
      ]),
      baselineCompileCheckService: new BaselineCompileCheckService(
        git,
        childProcessService,
        toolchain,
        { timeoutMs: checkCommandTimeoutMs, outputLimitChars: baselineCheckOutputLimitChars },
      ),
      checkCommandsByTarget,
      createConfigBuilder: (target, model): IScratchConfigBuilder | null =>
        createConfigBuilder(wiring, target, model),
      releaseBranch: defaultReleaseBranch,
    }),
    sdkModelDiffService: new SdkModelDiffService(),
    diagnosticsModule: createDiagnosticsModule(),
    workspaceRelativePathService: new WorkspaceRelativePathService(),
  });
  return { diff: (request) => diffService.diff(request) };
}

/**
 * Builds the check-only config files of a target's writer for one model, written where the baseline
 * check says: the writer's own configs, which name stainlex's installed toolchain by absolute path.
 *
 * @param wiring - the registered writers and the check runner that finds installed packages.
 * @param target - the target.
 * @param model - the SDK model the head build was written from.
 * @returns the builder, or `null` when the target has no writer.
 */
function createConfigBuilder(
  wiring: IDiffWiring,
  target: string,
  model: ISdkModel,
): IScratchConfigBuilder | null {
  const writer = wiring.writers.find((candidate) => candidate.target === target);
  if (writer === undefined) {
    return null;
  }
  return (sdkPath, configDirectory): readonly IScratchFile[] =>
    writer
      .buildCheckConfigFiles(model, {
        sdkPath,
        configDirectory,
        resolvePackageDirectory: (packageName) =>
          wiring.checkCommandRunnerService.resolveInstalledPath(target, packageName),
      })
      .map(({ path, content }) => ({ path, bytes: Buffer.from(content, 'utf8') }));
}
