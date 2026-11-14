import type { TypeReference } from '@stainlex/sdk-model';
import type { ITestOmittedValue, ITestValueTypeReader } from '@stainlex/writer-kit';

/**
 * The writer-kit `ITestValueTypeReader`, plus what Python's generated tests need of it beside the
 * deriver (task 474 fix rounds 1 and 2): each type as Python's params side writes it, and the
 * Python reason for a block the rewritten type caused. `PythonTestValueTypeReader` implements it.
 */
export interface IPythonTestValueTypeReader extends ITestValueTypeReader {
  /**
   * Gives a type as Python's params side writes it.
   *
   * @param type - a parameter's or property's type.
   * @returns the type a test value for Python is derived from.
   */
  toWrittenType(type: TypeReference): TypeReference;
  /**
   * Rewords a block the deriver gives for a shape `toWrittenType` rewrote.
   *
   * @param cause - a value with no valid derivation, as the deriver gives it.
   * @returns the value, with its Python reason when the rewritten type caused it.
   */
  rewordCause(cause: ITestOmittedValue): ITestOmittedValue;
}
