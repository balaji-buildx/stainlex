/**
 * What the F22 structural checklist reads of one built SDK (test support, M5 task 428).
 */
export interface ISurfaceBuild {
  /** The descriptions of the shapes the writer's inspection refuses, in its order. */
  readonly refusals: readonly string[];
  /** The written files' contents by path, or `null` when a refusal stops the write. */
  readonly files: ReadonlyMap<string, string> | null;
}
