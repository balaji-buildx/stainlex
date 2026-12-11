import type { JsonValue } from '@stainlex/config';

import type { IMonitorMultipartPartConfig } from './i-monitor-multipart-part-config.js';

/**
 * A raw HTTP request of a step (F48, appendix A.2). Exactly one of `url` and `path` is set, and at most one of
 * `json`, `form`, `multipart` and `text`.
 */
export interface IMonitorRequestConfig {
  /** One of GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS. */
  method: string;
  /** An absolute, templated URL. */
  url?: string;
  /** A path joined to `{{baseUrl}}`. */
  path?: string;
  /** Request headers, templated. */
  headers?: Record<string, string>;
  /** Query parameters, templated. */
  query?: Record<string, string>;
  /** A JSON body. */
  json?: JsonValue;
  /** A URL-encoded form body. */
  form?: Record<string, string>;
  /** A multipart body. */
  multipart?: IMonitorMultipartPartConfig[];
  /** A plain-text body. */
  text?: string;
}
