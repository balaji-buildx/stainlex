/**
 * The edition one target writer runs under.
 */
export interface ITargetEdition {
  /** The target name, for example `typescript`. */
  target: string;
  /** The resolved edition, in registry form: `typescript.2025-10-10`. */
  edition: string;
}
