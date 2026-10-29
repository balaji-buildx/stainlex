import type { IBuildOutcome } from '@stainlex/core';
import { DomainException } from '@stainlex/diagnostics';
import { CommanderError } from 'commander';

import { ExitCode } from '../enums/exit-code.enum.js';

/**
 * Decides the CLI's exit code (F42, conventions §4).
 */
export class ExitCodeService {
  /**
   * The exit code of a run that finished.
   *
   * @param outcome - the run's outcome.
   * @returns the exit code of the outcome's `error` when there is one; else `1` when the run failed
   *   (a diagnostic at or above `--fail-on`, a Fatal, or a failed step), else `0`.
   */
  resolveOutcomeExitCode(outcome: IBuildOutcome): ExitCode {
    if (outcome.error !== null) {
      return this.resolveErrorExitCode(outcome.error);
    }
    return outcome.isFailing ? ExitCode.failed : ExitCode.success;
  }

  /**
   * The exit code of a run that threw.
   *
   * @param error - what was thrown.
   * @returns `0` for commander's own help and version exits; `2` for any other commander error, all
   *   of which are usage errors; a `DomainException`'s own `exitCode`; and `3` for everything else.
   * @remarks
   * Commander reports a bad flag value or an unknown command with its own exit code `1`, which
   * would read as a failed build, so it is remapped to `2` (F42). Anything that is not a deliberate,
   * typed failure is an internal fault in stainlex, never a finding about the user's input: an
   * unknown diagnostic code, a duplicate writer or a plain `Error` all exit `3`.
   */
  resolveErrorExitCode(error: unknown): ExitCode {
    if (error instanceof CommanderError) {
      return error.exitCode === 0 ? ExitCode.success : ExitCode.usage;
    }
    if (error instanceof DomainException) {
      return error.exitCode === 1 ? ExitCode.failed : ExitCode.usage;
    }
    return ExitCode.internal;
  }
}
