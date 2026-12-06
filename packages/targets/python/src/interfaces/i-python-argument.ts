import type { ParameterLocation } from '@stainlex/sdk-model';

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
  /**
   * Where its param travels: `query` or `body` for a sent argument, `path` for a keyword path
   * parameter, `header` for a header argument. A method that sends both query and body splits its
   * transform by it (H resources/workspaces/sessions/messages.py:229-243@9be4f05).
   */
  location: ParameterLocation;
  /** What the spec says it is (`IParameterModel.description`), for the method's `Args:` entry; `null` when nothing. */
  description: string | null;
}
