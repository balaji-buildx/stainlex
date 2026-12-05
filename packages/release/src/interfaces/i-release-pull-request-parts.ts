import type { ChangelogWriterService } from '../services/changelog-writer.service.js';
import type { ExtraFilesUpdaterService } from '../services/extra-files-updater.service.js';
import type { ImplicitVersionFilesService } from '../services/implicit-version-files.service.js';
import type { ReleaseManifestService } from '../services/release-manifest.service.js';
import type { ReleaseTitleService } from '../services/release-title.service.js';
import type { VersionRulesService } from '../services/version-rules.service.js';

/**
 * The release-file collaborators of `ReleasePullRequestService`, grouped so its constructor stays
 * within the parameter cap.
 */
export interface IReleasePullRequestParts {
  /** Computes the next version and orders versions. */
  readonly versions: VersionRulesService;
  /** Writes the release's changelog section. */
  readonly changelog: ChangelogWriterService;
  /** Reads and writes `.release-please-manifest.json`. */
  readonly manifests: ReleaseManifestService;
  /** Rewrites the version in each `extra-files` entry. */
  readonly extraFiles: ExtraFilesUpdaterService;
  /** Bumps the files the `release-type` bumps with no `extra-files` entry. */
  readonly implicitFiles: ImplicitVersionFilesService;
  /** Writes the title and decides whether a person's edit to it sets the version. */
  readonly titles: ReleaseTitleService;
}
