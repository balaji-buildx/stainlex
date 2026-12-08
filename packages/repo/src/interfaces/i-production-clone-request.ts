/**
 * One target's output path and the repository it must be a clone of.
 */
export interface IProductionCloneRequest {
  /** The target name, for example `typescript`. */
  readonly target: string;
  /** The target's `output_path`: the directory that must be a clone. */
  readonly outputPath: string;
  /** `targets.<target>.production_repo`, `org/repo` or `org/repo#branch`, or `null` when unset. */
  readonly productionRepo: string | null;
}
