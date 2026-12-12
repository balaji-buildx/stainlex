import type { IR2HttpMetadata } from './i-r2-http-metadata.js';

/**
 * The options of an R2 `put` (F48, M16 appendix §A.3, facts G9): only the member the report store sets.
 */
export interface IR2PutOptions {
  /** The object's HTTP metadata. */
  httpMetadata: IR2HttpMetadata;
}
