import type { IRelease } from '../interfaces/i-release.js';
import type { IReleaseAsset } from '../interfaces/i-release-asset.js';
import type { IReleaseDraft } from '../interfaces/i-release-draft.js';

/**
 * The part of a forge that holds releases and their assets (F38).
 *
 * @remarks
 * A host with no forge answers every call with "nothing there" and reports that no forge is
 * configured, so a release flow degrades to the tag alone rather than failing.
 */
export interface IReleaseHost {
  /**
   * Finds the release made at a tag.
   *
   * @param tag - the release's tag.
   * @returns the release, or `null` when there is none.
   */
  findRelease(tag: string): Promise<IRelease | null>;

  /**
   * Creates a release.
   *
   * @param draft - the release to create.
   * @returns the release as the host now holds it, or `null` when the host has no forge to hold it.
   */
  createRelease(draft: IReleaseDraft): Promise<IRelease | null>;

  /**
   * Attaches a file to a release.
   *
   * @param releaseId - the release's identifier, as `createRelease` returned it.
   * @param asset - the file to attach.
   */
  uploadAsset(releaseId: string, asset: IReleaseAsset): Promise<void>;
}
