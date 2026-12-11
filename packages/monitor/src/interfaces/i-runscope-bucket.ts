/**
 * A bucket from the Runscope API (`/buckets/{key}`, raw 10 section 1.4).
 *
 * @remarks
 * The response wrapper and the body's keys are UNCONFIRMED; only the path's `{key}` is documented.
 */
export interface IRunscopeBucket {
  /** The bucket key. UNCONFIRMED. */
  key: string;
  /** The bucket name. UNCONFIRMED. */
  name?: string;
}
