import type { IReleaseDraft } from './i-release-draft.js';

/**
 * A release as a host holds it: the draft that created it, plus the host's handle for it.
 */
export interface IRelease extends IReleaseDraft {
  /** The host's identifier for the release. */
  readonly id: string;
  /** Where a person opens the release, or `null` when the host has no web page. */
  readonly url: string | null;
  /** The names of the files attached to the release, so a rerun uploads only those still missing. */
  readonly assetNames: readonly string[];
}
