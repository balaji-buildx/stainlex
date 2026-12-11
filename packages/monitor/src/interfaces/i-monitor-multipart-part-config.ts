/**
 * One part of a multipart request body (F48, appendix A.2).
 */
export interface IMonitorMultipartPartConfig {
  /** The form field name. */
  name: string;
  /** The part's content, templated. */
  value: string;
  /** The file name, which makes the part a file. */
  fileName?: string;
  /** The part's content type. */
  contentType?: string;
}
