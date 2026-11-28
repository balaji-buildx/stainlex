import type { ISkippableTargetConfig } from '../interfaces/i-skippable-target-config.js';
import type { ITargetsConfig } from '../interfaces/i-targets-config.js';

/**
 * Finds the targets whose `production_repo` names a repository: the rule release mode and
 * `release status` share to pick the target an SDK repository belongs to (F38).
 *
 * @remarks
 * The match is on `owner/repo`, ignoring case and any `#branch`: a stainlex rule, UNCONFIRMED against
 * Stainless, whose hosted service knew the repository of each target.
 *
 * @param targets - the config's `targets` section, if there is one.
 * @param repository - `owner/repo`.
 * @returns the matching target names in ordinal order; empty when none names the repository.
 */
export const findTargetsNamingRepository = (
  targets: ITargetsConfig | undefined,
  repository: string,
): string[] => {
  const blocks: Readonly<Record<string, ISkippableTargetConfig | undefined>> = { ...targets };
  return Object.keys(blocks)
    .filter((name) => {
      const [slug = ''] = (blocks[name]?.production_repo ?? '').split('#');
      return slug !== '' && slug.toLowerCase() === repository.toLowerCase();
    })
    .sort((left, right) => (left < right ? -1 : Number(left > right)));
};
