import type { IReleaseAsset, IReviewRequest } from '@stainlex/repo';

import type { IReleaseConfig } from './i-release-config.js';

/** What a merged release PR is published from: the PR, the commit it produced and the release's files (F38). */
export interface IReleasePublicationRequest {
  /** The release PR, as the forge holds it after the merge; its title carries the version. */
  readonly mergedRequest: IReviewRequest;
  /** `release-please-config.json`: `include-v-in-tag` and `pull-request-title-pattern`. */
  readonly config: IReleaseConfig;
  /** The SDK repository's working directory, whose remote receives the tag. */
  readonly repositoryPath: string;
  /** The remote's name. */
  readonly remote: string;
  /** The full hash of the commit the merge made on the release branch: the tag points at it. */
  readonly releaseCommit: string;
  /** `CHANGELOG.md` as it is at `releaseCommit`. */
  readonly changelog: string;
  /** `targets.*.publish.release.prerelease`: whether the forge release is marked a pre-release. */
  readonly prerelease: boolean;
  /** `targets.*.publish.github.release_assets`, read from disk: each file to attach. */
  readonly assets: readonly IReleaseAsset[];
}
