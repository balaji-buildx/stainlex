/**
 * One placeholder name the SDK runtime files use for a per-SDK class, and what it becomes: the
 * client class name with a prefix and a suffix around it.
 */
export interface IRuntimePlaceholder {
  /** The placeholder, as a global whole-word pattern. */
  pattern: RegExp;
  /** Written before the client class name, for example `Base`. */
  prefix: string;
  /** Written after the client class name, for example `Error`. */
  suffix: string;
  /**
   * Whether the placeholder names `Base<Client>`, which only an SDK with `enable_treeshaking` splits
   * off: without it the prefix is dropped and the placeholder names the client class (H-M7 13).
   */
  isClientBase: boolean;
}
