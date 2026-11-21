import type { ReleaseConfigService, ReleaseManifestService } from '@stainlex/release';
import type { GitRepositoryService } from '@stainlex/repo';
import type { IClock } from '@stainlex/writer-kit';

/**
 * The services `AdoptionReleaseStateService` reads release state through.
 */
export interface IAdoptionReleaseStateParts {
  /** Reads the release files at the integrated tip, in the scratch clone only. */
  gitRepositoryService: GitRepositoryService;
  /** Reads `.release-please-manifest.json`. */
  releaseManifestService: ReleaseManifestService;
  /** Reads `release-please-config.json` and raises `Release/UnsupportedOption`. */
  releaseConfigService: ReleaseConfigService;
  /** The only source of the current time (P3). */
  clock: IClock;
}
