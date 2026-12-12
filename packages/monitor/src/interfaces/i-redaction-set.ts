import type { IRedactedSecret } from './i-redacted-secret.js';

/** The secrets to remove from anything the monitor prints or sends. */
export interface IRedactionSet {
  /** Secrets of `redactionMinLength` or more characters, longest value first. */
  secrets: readonly IRedactedSecret[];
}
