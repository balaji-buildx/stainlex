import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `STAINLEX_PYTHON_VERSION` or `STAINLEX_PYDANTIC_MAJOR`, the Python runtime leg's
 * variables (M5 task 426), holds a value the leg cannot take (proposed name).
 *
 * @remarks
 * Exit `2`, invalid usage. A value the leg does not recognise is refused instead of replaced by the
 * default, so a matrix leg can never run on another Python or Pydantic than it names (P1).
 */
export class PythonRuntimeLegInvalidException extends DomainException {
  readonly code = 'pythonRuntimeLegInvalid';

  readonly exitCode = 2;

  /**
   * @param variable - the variable's name.
   * @param value - what it holds.
   * @param accepted - what the leg accepts, in words.
   */
  constructor(
    readonly variable: string,
    readonly value: string,
    accepted: string,
  ) {
    super(`${variable} is '${value}', but the Python runtime leg accepts ${accepted}.`);
  }
}
