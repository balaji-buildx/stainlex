/**
 * Which band a measured gap between two requests must fall in (D68).
 */
export enum GapKind {
  /** A jittered retry backoff: `[0.75·baseMs − 25, baseMs + 250]`. */
  backoff = 'backoff',
  /** A wait the server directed, such as `retry-after`: `[baseMs − 25, baseMs + 250]`. */
  directed = 'directed',
}
