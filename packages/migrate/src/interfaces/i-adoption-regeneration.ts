/**
 * Step 3 of `stainlex adopt`, the regeneration: T1, built at the pinned S and C into the scratch
 * clone's working tree over G0's index, with the manifest version in the release-managed paths.
 */
export interface IAdoptionRegeneration {
  /** The target built as T1, or `null` when none was (the detail says why). */
  target: string | null;
  /** The scratch clone holding T1; `null` when no T1 was written and the clone was deleted. */
  clonePath: string | null;
  /** The version read from the integrated branch's manifest and written; `null` when it has none. */
  manifestVersion: string | null;
  /** One trace line: what T1 is, or why there is none, ending without a full stop. */
  detail: string;
}
