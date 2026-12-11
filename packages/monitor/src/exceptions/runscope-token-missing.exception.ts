import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `monitor import runscope --bucket` finds no token in the environment variable `--token-env` names
 * (diagnostic `Monitor/RunscopeTokenMissing`, UNCONFIRMED until appendix §E lists it).
 *
 * @remarks
 * Exit `2`: invalid usage, which the user fixes by exporting the variable. It is raised before any request leaves
 * the machine. The message names the variable, never a value.
 */
export class RunscopeTokenMissingException extends DomainException {
  readonly code = 'Monitor/RunscopeTokenMissing';

  readonly exitCode = 2;

  /** @param variable - the environment variable that should hold the Runscope token. */
  constructor(readonly variable: string) {
    super(`No Runscope token was found: set the ${variable} environment variable.`, []);
  }
}
