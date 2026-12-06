/**
 * What the F23 structural checklist reads of one built Go SDK (test support, M5b task 469).
 */
export interface IGoSurfaceBuild {
  /** The descriptions of the shapes the writer's inspection refuses, in its order. */
  readonly refusals: readonly string[];
  /** The written files' contents by path, or `null` when a refusal stops the write. */
  readonly files: ReadonlyMap<string, string> | null;
}
