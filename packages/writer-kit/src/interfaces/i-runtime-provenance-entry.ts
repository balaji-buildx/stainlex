import type { RuntimeAdmissionClause } from '../enums/runtime-admission-clause.enum.js';

/**
 * The evidence for one runtime file a target writer ships (review focus 5). The shipped file itself
 * carries none: its comments follow the published Stainless shape.
 */
export interface IRuntimeProvenanceEntry {
  /**
   * The file's POSIX path in the SDK, for example `option/middleware.go`; for Python, in the SDK's
   * package folder, for example `_utils/_path.py`.
   */
  path: string;
  /** The reference files it follows, as `<key> <path>:<lines>@<sha7>`, `;`-separated. */
  citation: string;
  /** The clause that admits it. */
  clause: RuntimeAdmissionClause;
}
