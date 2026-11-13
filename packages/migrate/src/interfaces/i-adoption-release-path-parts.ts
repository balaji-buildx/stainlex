import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type {
  ExtraFilesUpdaterService,
  ReleaseConfigService,
  ReleaseManifestService,
} from '@stainlex/release';
import type { GitRepositoryService } from '@stainlex/repo';

/**
 * The services `AdoptionReleasePathService` reads the release files with and rewrites versions by.
 */
export interface IAdoptionReleasePathParts {
  /** Reads the release files at the integrated branch and G0, in the scratch clone. */
  gitRepositoryService: GitRepositoryService;
  /** Reads `.release-please-manifest.json`. */
  releaseManifestService: ReleaseManifestService;
  /** Reads `release-please-config.json`. */
  releaseConfigService: ReleaseConfigService;
  /** Rewrites the version in an `extra-files` entry, as release-please does. */
  extraFilesUpdaterService: ExtraFilesUpdaterService;
  /**
   * Makes the collector the config is read into. Its `Release/UnsupportedOption` findings are
   * dropped: reporting the release state is step 7's (task 624), which reads the same file.
   */
  createCollector: () => DiagnosticCollector;
}
