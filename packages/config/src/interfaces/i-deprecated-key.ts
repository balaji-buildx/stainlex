/**
 * A config key Stainless renamed, and the name that replaces it.
 *
 * @remarks
 * Only renames belong here: `ConfigValidationService` raises `Config/Deprecated` naming the
 * replacement and reads both spellings, the new one winning. A rename stays within one mapping.
 */
export interface IDeprecatedKey {
  /** The deprecated key, in key-path notation. */
  readonly keyPath: string;
  /** The key that replaces it, in key-path notation. */
  readonly replacement: string;
  /** Where Stainless flags the rename: a cited source, never an invented one. */
  readonly source: string;
}
