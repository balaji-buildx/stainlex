import type { IConfigRevision } from './i-config-revision.js';

/**
 * The scratch clone of one `stainlex adopt` run (M7 design §3.3, decision 2): every git read of
 * the run happens here, T1 is written into its working tree, and deleting it is the rollback
 * before `--push`.
 */
export interface IAdoptionWorkspace {
  /** The user's repository, as given. Only precondition 4's clean-tree check reads it in place. */
  sourcePath: string;
  /** The scratch clone, `<start>/.stainlex/adopt/<repo-name>/`: every ref of the source, verbatim. */
  clonePath: string;
  /**
   * The first directory above the clone this run created (`.stainlex/` or `.stainlex/adopt/`),
   * which a rollback removes when it is left empty; `null` when both already existed.
   */
  createdRoot: string | null;
  /** Where the build writes every target, one directory each, inside the clone's `.git`. */
  outputRoot: string;
  /** Where a config-repo commit's tree is written to be measured, inside the clone's `.git`. */
  inputsRoot: string;
  /** The copy of the config repository's `HEAD`; `null` without `--config-repo`. */
  configRevision: IConfigRevision | null;
}
