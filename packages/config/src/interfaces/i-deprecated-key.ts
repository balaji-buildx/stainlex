/**
 * A config key Stainless renamed, and the name that replaces it.
 */
export interface IDeprecatedKey {
  /** The deprecated key, in key-path notation. */
  readonly keyPath: string;
  /** The key that replaces it, in key-path notation. */
  readonly replacement: string;
  /** Where Stainless flags the rename: a cited source, never an invented one. */
  readonly source: string;
}
