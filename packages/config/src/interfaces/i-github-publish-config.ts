import type { IReleaseAssetConfig } from './i-release-asset-config.js';

/**
 * `targets.<target>.publish.github`: what each GitHub release carries beyond its notes (F39 key; the
 * action's release mode reads it, M6 task 591).
 */
export interface IGithubPublishConfig {
  /** Files attached to each release: a repository path, or a name and path. */
  readonly release_assets?: ReadonlyArray<string | IReleaseAssetConfig>;
}
