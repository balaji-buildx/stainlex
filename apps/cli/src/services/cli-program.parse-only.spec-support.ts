import { createStainlexCore } from '@stainlex/core';
import { FakeClock } from '@stainlex/monitor/test-support';
import { Command } from 'commander';
import { vi } from 'vitest';

import type { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

/** How one command line parsed: the exit code the program ended with and what it wrote to stderr. */
export interface IParseOnlyOutcome {
  exitCode: ExitCode;
  stderr: string;
}

/**
 * Parses one `stainlex` command line with the real program and runs no command.
 *
 * @remarks
 * Every command's action is swapped for a no-op while the program is built, so commander still checks flags,
 * choices, arguments and the `preAction` hook. A line that parses ends with exit code `0` and nothing on stderr.
 *
 * @param args - the command line after `stainlex`.
 * @param startDirectory - where the program says it was run.
 * @returns how the line parsed.
 */
export async function parseCommandLineOnly(
  args: readonly string[],
  startDirectory: string,
): Promise<IParseOnlyOutcome> {
  const originalAction: unknown = Reflect.get(Command.prototype, 'action');
  if (typeof originalAction !== 'function') {
    throw new TypeError('commander no longer has Command.prototype.action');
  }
  const noOp = (): void => undefined;
  const spy = vi.spyOn(Command.prototype, 'action').mockImplementation(function replaceAction(
    this: Command,
  ) {
    Reflect.apply(originalAction, this, [noOp]);
    return this;
  });
  try {
    const reporter = new CapturingReporter();
    const exitCode = await new CliProgramService(
      () =>
        createStainlexCore({
          clock: new FakeClock(new Date('2026-12-11T10:00:00.000Z')),
          random: { nextFloat: () => 0.5 },
        }),
      reporter,
      new ExitCodeService(),
      new FakeHostProcess(),
    ).run(['node', 'stainlex', ...args], startDirectory);
    return { exitCode, stderr: reporter.stderr };
  } finally {
    spy.mockRestore();
  }
}
