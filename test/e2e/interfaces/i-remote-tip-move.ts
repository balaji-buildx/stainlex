/** One branch tip a bare remote held before and after a regeneration pushed to it (task 570). */
export interface IRemoteTipMove {
  /** The bare remote's directory. */
  readonly remote: string;
  /** The branch, by name. */
  readonly branch: string;
  /** Its tip before the push. */
  readonly before: string;
  /** Its tip after the push. */
  readonly after: string;
}
