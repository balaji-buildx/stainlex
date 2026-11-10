import type { PythonParameterConvention } from '../enums/python-parameter-convention.enum.js';

/** One parameter read back from a Python callable's signature text. */
export interface IPythonParameter {
  /** The parameter's name, without its `*` or `**`. */
  name: string;
  /** How a caller may pass it. */
  convention: PythonParameterConvention;
  /** Its type text; empty for a parameter with no annotation. */
  typeText: string;
  /** Whether it has a default value, which the reader writes as `= ...`. */
  hasDefault: boolean;
  /** Its place among the parameters a caller can pass by position; `-1` when it has none. */
  positionalIndex: number;
}
