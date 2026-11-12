import type { Command } from 'commander';

import { ExitCode } from '../enums/exit-code.enum.js';
import type { IBuildCommandOptions } from '../interfaces/i-build-command-options.js';
import type { ICommandRun } from '../interfaces/i-command-run.js';
import type { PipelineRunner } from '../interfaces/pipeline-runner.js';

/**
 * Adds `stainlex build` to the program (F42, F37): builds every enabled target, and with
 * `--integrate` commits each onto the `generated` branch of the clone at its output path instead of
 * replacing that path.
 */
export class BuildCommandRegistrationService {
  /**
   * Adds `build [--skip-tests] [--integrate [--push]]`.
   *
   * @param program - the program the command joins.
   * @param commandRun - the run whose pipeline the command calls.
   * @param runPipeline - runs the pipeline and prints the outcome.
   */
  register(program: Command, commandRun: ICommandRun, runPipeline: PipelineRunner): void {
    const { stainlexCore } = commandRun;
    program
      .command('build')
      .description('Build every enabled target and run its checks.')
      .option(
        '--skip-tests',
        "skip the SDK's tests after generation (the type-check still runs)",
        false,
      )
      .option(
        '--integrate',
        "build in a scratch directory and commit onto the 'generated' branch of the clone at each target's output_path (which must be a clone of its production_repo)",
        false,
      )
      .option(
        '--push',
        "with --integrate, push 'generated' to origin after each commit, fast-forward only",
        false,
      )
      .option(
        '--resume',
        'with --integrate, resume after a conflict pull request merges (not available yet)',
        false,
      )
      .action((options: IBuildCommandOptions, command: Command) => {
        this.assertIntegrateFlags(command, options);
        return runPipeline(command, (request) =>
          stainlexCore.build({
            ...request,
            isTestStepSkipped: options.skipTests,
            isIntegrating: options.integrate,
            isPushing: options.push,
          }),
        );
      });
  }

  /**
   * Refuses `build` flags that make no sense together, before anything runs (stainlex's own rules,
   * UNCONFIRMED): `--push` and `--resume` belong to `--integrate`, and `--resume` waits for the
   * conflict pull request (M6 task 564).
   *
   * @throws CommanderError, a usage error (exit `2`).
   */
  private assertIntegrateFlags(command: Command, options: IBuildCommandOptions): void {
    if (!options.integrate && (options.push || options.resume)) {
      command.error('error: --push and --resume need --integrate.', {
        exitCode: ExitCode.usage,
        code: 'stainlex.integrateFlag',
      });
    }
    if (options.resume) {
      command.error('error: --resume lands with the conflict pull request (F37, M6 task 564).', {
        exitCode: ExitCode.usage,
        code: 'stainlex.resumeNotYetAvailable',
      });
    }
  }
}
