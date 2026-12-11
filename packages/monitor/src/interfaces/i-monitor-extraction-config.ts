import type { ExtractionSource } from '../enums/extraction-source.enum.js';

/**
 * One value a step stores in a variable for later steps (F48, appendix A.3).
 */
export interface IMonitorExtractionConfig {
  /** Where to read the value. */
  from: ExtractionSource;
  /** A JSONPath subset; for `from: json`. */
  path?: string;
  /** A header name; for `from: header`. */
  name?: string;
  /** The variable that receives the value. */
  as: string;
}
