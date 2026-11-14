import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when an action input has a value the action cannot read, such as `fail_on: sometimes`, or
 * when the entry file sits in no mode's directory.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing ran, and the same workflow works once the value is fixed.
 */
export class ActionInputInvalidException extends DomainException {
  readonly code = 'actionInputInvalid';

  readonly exitCode = 2;

  /**
   * @param input - the input's name, or `mode` for the entry path.
   * @param value - the value it had.
   * @param expected - the values it may take.
   */
  constructor(
    readonly input: string,
    readonly value: string,
    readonly expected: readonly string[],
  ) {
    super(`The action input ${input} is '${value}'; expected one of: ${expected.join(', ')}.`);
  }
}
