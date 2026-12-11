/**
 * The request a step sent, as the run report shows it (F48, appendix C.2): redacted, with no headers and no body.
 */
export interface IMonitorRequestSummary {
  /** The HTTP method. */
  method: string;
  /** The resolved URL, redacted. */
  url: string;
}
