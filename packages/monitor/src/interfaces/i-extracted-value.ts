/**
 * One value a step extracted from its response, ready for the next steps' variable scope (F48, appendix A.3).
 */
export interface IExtractedValue {
  /** The variable that receives the value (`IMonitorExtractionConfig.as`). */
  as: string;
  /** The value as text: a string as it is, any other JSON value as JSON text, the status as its digits. */
  value: string;
}
