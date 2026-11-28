import type { IPythonAnnotation } from './i-python-annotation.js';

/**
 * One keyword-only argument of a resource method: a param the caller passes by keyword.
 */
export interface IPythonArgument {
  /** The Python name. */
  name: string;
  /** Its annotation, without the `| Omit` an optional argument adds. */
  annotation: IPythonAnnotation;
  /** Whether the caller must pass it. */
  isRequired: boolean;
  /** What the spec says it is (`IParameterModel.description`), for the method's `Args:` entry; `null` when nothing. */
  description: string | null;
}
