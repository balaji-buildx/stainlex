import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { DiagnosticSeverity, type DiagnosticCollector } from '@stainlex/diagnostics';
import { TargetCheckStep, type TargetWriterRegistryService } from '@stainlex/writer-kit';

import { CheckCommandUnavailableException } from '../exceptions/check-command-unavailable.exception.js';
import type { ICheckCommandOutcome } from '../interfaces/i-check-command-outcome.js';
import type { ICheckCommandRequest } from '../interfaces/i-check-command-request.js';
import type { IChildProcessOutcome } from '../interfaces/i-child-process-outcome.js';
import type { ChildProcessService } from './child-process.service.js';

/**
 * The diagnostic code of each step's failure: Stainless's Misc codes, which carry no prefix (F35).
 * A `Record` over the enum, so adding a step without a code does not compile.
 */
const failureCodeByStep: Record<TargetCheckStep, string> = {
  [TargetCheckStep.lint]: 'LinterCommandError',
  [TargetCheckStep.test]: 'TestCommandError',
};

/** How much of a failing command's output is put in the diagnostic: the end, where the cause is. */
const outputTailChars = 2000;

/**
 * Asks every check command for plain text. Tools that colour their output (Jest, through chalk)
 * would otherwise put ANSI escape codes into the diagnostic message.
 */
const plainOutputEnvironment: Readonly<Record<string, string>> = {
  NO_COLOR: '1',
  FORCE_COLOR: '0',
};

/**
 * Runs a target's lint and test commands against its generated output, and turns a failure into a
 * diagnostic (F35).
 *
 * @remarks
 * Each command is a package bin specifier such as `typescript/bin/tsc`, declared by the target
 * writer. It is resolved from stainlex's own installation and run with `process.execPath`, never
 * through a shell, so the same code runs on Windows and Linux and the output path may contain
 * spaces. The working directory is the output path, and the environment is stainlex's own plus the
 * request's variables, with colour turned off.
 *
 * A command that runs past the time limit is killed with every process it started and reported as
 * its step's failure, so a hung test runner cannot hang `stainlex build`.
 */
export class CheckCommandRunnerService {
  private readonly nodeRequire = createRequire(import.meta.url);

  /**
   * @param targetWriterRegistryService - finds the target writer that declares the commands.
   * @param childProcessService - runs each command within the time limit.
   * @param timeoutMs - how long one command may run.
   */
  constructor(
    private readonly targetWriterRegistryService: TargetWriterRegistryService,
    private readonly childProcessService: ChildProcessService,
    private readonly timeoutMs: number,
  ) {}

  /**
   * Runs one verification step of one target.
   *
   * @param request - the target, the step, the output path and the extra environment variables.
   * @param collector - receives a `LinterCommandError` or `TestCommandError` when the step fails.
   * @returns `true` when the step passed or the target declares no command for it, `false` when it
   *   failed.
   * @throws CheckCommandUnavailableException when no writer is registered for the target or the
   *   command's package is not installed with stainlex.
   */
  async run(request: ICheckCommandRequest, collector: DiagnosticCollector): Promise<boolean> {
    const { target, step } = request;
    const writer = this.targetWriterRegistryService.find(target);
    if (writer === null) {
      throw new CheckCommandUnavailableException(target, 'no target writer is registered for it');
    }
    const checkCommand = writer.checkCommands.find((candidate) => candidate.step === step);
    if (checkCommand === undefined) {
      return true;
    }
    const outcome = this.toCheckCommandOutcome(
      await this.childProcessService.run({
        command: process.execPath,
        args: [this.resolveCommandPath(target, checkCommand.command), ...checkCommand.args],
        cwd: request.outputPath,
        environment: { ...plainOutputEnvironment, ...request.environment },
        timeoutMs: this.timeoutMs,
        outputLimitChars: outputTailChars,
      }),
    );
    if (outcome.succeeded) {
      return true;
    }
    collector.add({
      code: failureCodeByStep[step],
      severity: DiagnosticSeverity.error,
      message: `The ${target} ${step} step failed (${outcome.summary}): ${checkCommand.command}\n${outcome.outputTail}`,
      location: { spec: null, config: null },
      target,
      fix: null,
    });
    return false;
  }

  /**
   * Finds a package bin on disk by walking the `node_modules` directories above this file.
   *
   * @remarks
   * Not `require.resolve` on the specifier itself: a package's `exports` map may hide a bin path
   * (`jest/bin/jest.js` is exported only as `jest/bin/jest`), and a bin is a file to run, not a
   * module to import.
   */
  private resolveCommandPath(target: string, command: string): string {
    const searchDirectories = this.nodeRequire.resolve.paths(command) ?? [];
    const found = searchDirectories
      .map((directory) => join(directory, command))
      .find((candidate) => existsSync(candidate));
    if (found === undefined) {
      throw new CheckCommandUnavailableException(
        target,
        `${command} is not installed with stainlex`,
      );
    }
    return found;
  }

  /**
   * Says how a command ended, keeping the tail of everything it printed.
   */
  private toCheckCommandOutcome(childOutcome: IChildProcessOutcome): ICheckCommandOutcome {
    return {
      succeeded: childOutcome.exitCode === 0 && !childOutcome.timedOut,
      summary: this.describeEnding(childOutcome),
      outputTail: childOutcome.output.trim(),
    };
  }

  /**
   * How a command ended, in words.
   */
  private describeEnding(childOutcome: IChildProcessOutcome): string {
    if (childOutcome.timedOut) {
      return `timed out after ${this.timeoutMs} ms and was stopped`;
    }
    if (childOutcome.spawnError !== null) {
      return childOutcome.spawnError;
    }
    return childOutcome.exitCode === null
      ? `killed by ${childOutcome.signal ?? 'a signal'}`
      : `exited with code ${childOutcome.exitCode}`;
  }
}
