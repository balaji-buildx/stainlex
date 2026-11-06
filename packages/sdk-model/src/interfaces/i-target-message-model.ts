/**
 * A message that applies to one target only, such as a deprecation message for `go` (F6).
 */
export interface ITargetMessageModel {
  /** The target, a language name from the config reference, `node` read as `typescript`. */
  target: string;
  /** The message for that target. */
  message: string;
}
