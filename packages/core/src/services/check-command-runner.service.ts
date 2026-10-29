import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { DiagnosticSeverity, type DiagnosticCollector } from '@stainlex/diagnostics';
import { TargetCheckStep, type TargetWriterRegistryService } from '@stainlex/writer-kit';

import { CheckCommandUnavailableException } from '../exceptions/check-command-unavailable.exception.js';
import type { ICheckCommandOutcome } from '../interfaces/i-check-command-outcome.js';
import type { ICheckCommandRequest } from '../interfaces/i-check-command-request.js';
import type { EnvService } from './env.service.js';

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
 * Runs a target's lint and test commands against its generated output, and turns a failure into a
 * diagnostic (F35).
 *
 * @remarks
 * Each command is a package bin specifier such as `typescript/bin/tsc`, declared by the target
 * writer. It is resolved from stainlex's own installation and run with `process.execPath`, never
 * through a shell, so the same code runs on Windows and Linux and the output path may contain
 * spaces. The working directory is the output path, and the environment is stainlex's own plus the
 * request's variables, built by `EnvService`.
 */
export class CheckCommandRunnerService {
  private readonly nodeRequire = createRequire(import.meta.url);

  /**
   * @param targetWriterRegistryService - finds the target writer that declares the commands.
   * @param envService - builds each command's environment.
   */
  constructor(
    private readonly targetWriterRegistryService: TargetWriterRegistryService,
    private readonly envService: EnvService,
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
    const outcome = await this.execute(
      this.resolveCommandPath(target, checkCommand.command),
      checkCommand.args,
      request,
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
   * Runs the command to completion, keeping the tail of everything it prints.
   */
  private execute(
    commandPath: string,
    args: readonly string[],
    request: ICheckCommandRequest,
  ): Promise<ICheckCommandOutcome> {
    return new Promise((resolve) => {
      let outputTail = '';
      const keepTail = (chunk: Buffer): void => {
        outputTail = `${outputTail}${chunk.toString('utf8')}`.slice(-outputTailChars);
      };
      const child = spawn(process.execPath, [commandPath, ...args], {
        cwd: request.outputPath,
        env: this.envService.resolveChildEnvironment(request.environment),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      child.stdout.on('data', keepTail);
      child.stderr.on('data', keepTail);
      child.once('error', (error: Error) => {
        resolve({ succeeded: false, summary: error.message, outputTail: outputTail.trim() });
      });
      child.once('close', (exitCode, signal) => {
        resolve({
          succeeded: exitCode === 0,
          summary:
            exitCode === null
              ? `killed by ${signal ?? 'a signal'}`
              : `exited with code ${exitCode}`,
          outputTail: outputTail.trim(),
        });
      });
    });
  }
}
