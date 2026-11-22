import type { ISharedPublishConfig } from './i-shared-publish-config.js';

/**
 * The keys every `targets.<name>` block accepts: `skip`, which lists a target without generating it
 * (F20, D21), and F37's `production_repo` and `keep_files`, which `build --integrate` reads.
 */
export interface ISkippableTargetConfig {
  /** `true` when the target is listed but not generated. */
  readonly skip?: boolean;
  /** The customer repo, `org/repo` or `org/repo#branch`; `null` for a target with no repo yet (F37). */
  readonly production_repo?: string | null;
  /** Repo-relative paths that regeneration never deletes or overwrites (F37). */
  readonly keep_files?: readonly string[];
  /** The `publish` keys every target shares; the action's release mode reads them (F38, F39). */
  readonly publish?: ISharedPublishConfig;
}
