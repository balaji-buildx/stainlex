/**
 * Where an extraction reads a value from, to store it in a variable (F48, appendix A.3).
 */
export enum ExtractionSource {
  /** A JSONPath result in the JSON body, selected by `path`. */
  json = 'json',
  /** A response header, named by `name`. */
  header = 'header',
  /** The HTTP status code. */
  status = 'status',
  /** The whole body as text (2026-12-12: Runscope's `response_text` extraction). */
  text = 'text',
}
