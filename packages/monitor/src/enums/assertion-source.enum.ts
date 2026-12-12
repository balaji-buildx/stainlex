/**
 * The part of a response an assertion reads (F48, appendix A.3).
 */
export enum AssertionSource {
  /** The HTTP status code, a number. */
  status = 'status',
  /** A response header, named by `name`; a string, or missing. */
  header = 'header',
  /** A JSONPath result in the JSON body, selected by `path`; or missing. */
  json = 'json',
  /** The body as a string. */
  text = 'text',
  /** The response time in milliseconds. */
  responseTime = 'responseTime',
  /** The body size in bytes. */
  responseSize = 'responseSize',
}
