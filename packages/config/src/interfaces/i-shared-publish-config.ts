import type { IGithubPublishConfig } from './i-github-publish-config.js';
import type { IReleasePublishConfig } from './i-release-publish-config.js';

/**
 * The `publish` keys every target accepts, which the action's release mode reads (F38, F39; M6 task
 * 591). A target's own `publish` section extends it with its registries.
 */
export interface ISharedPublishConfig {
  /** The GitHub release's attachments. */
  readonly github?: IGithubPublishConfig;
  /** The release PR's branch and the release's pre-release flag. */
  readonly release?: IReleasePublishConfig;
}
