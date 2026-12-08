/**
 * The `codeflow` section of `stainless.yml`: the keys stainlex reads (F34).
 */
export interface ICodeflowConfig {
  /** `CODEOWNERS` entries: a path glob mapped to the owners of the files it matches. */
  readonly code_owners?: Readonly<Record<string, readonly string[]>>;
  /** Writes the `detect-breaking-changes` workflow and script into each SDK repository (F41). */
  readonly detect_breaking_changes?: boolean;
  /** `false` turns registry publishing off: no publish workflow or script is written (F39). */
  readonly publish_packages?: boolean;
  /** The GitHub environment a registry's publish job runs in, unless the registry names its own (F39). */
  readonly release_environment?: string;
  /** The user names asked to review the release PR; the action's release mode reads it (F38). */
  readonly reviewers?: readonly string[];
}
