/**
 * The `codeflow` section of `stainless.yml`: the keys stainlex reads (F34).
 */
export interface ICodeflowConfig {
  /** `CODEOWNERS` entries: a path glob mapped to the owners of the files it matches. */
  readonly code_owners?: Readonly<Record<string, readonly string[]>>;
}
