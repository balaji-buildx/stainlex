import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type {
  ChangelogWriterService,
  ConventionalCommitService,
  MaturityLadderService,
  ReleaseConfigService,
  ReleaseManifestService,
  VersionRulesService,
} from '@stainlex/release';
import type { GitRepositoryService } from '@stainlex/repo';

import type { BuildService } from '../services/build.service.js';
import type { IReleaseBreakFinder } from './i-release-break-finder.js';

/** The services `release status` runs: the lint pass, git, and the release package's rules. */
export interface IReleaseStatusParts {
  /** Runs the lint pass the maturity ladder reads, and returns the targets and ignore rules. */
  buildService: Pick<BuildService, 'lintWithRunState'>;
  /** Makes the collector the release config's findings go to. */
  diagnosticsModule: IDiagnosticsModule;
  /** Finds the repository's root and its `origin` URL. */
  gitRepositoryService: Pick<GitRepositoryService, 'resolveTopLevel' | 'readRemoteUrl'>;
  /** Finds the breaks since the last release, as release mode does. */
  releaseBreakFinder: IReleaseBreakFinder;
  /** Lists the commits since the last release. */
  conventionalCommitService: Pick<ConventionalCommitService, 'listCommitsSince'>;
  /** Computes the next version. */
  versionRulesService: VersionRulesService;
  /** Writes the changelog preview. */
  changelogWriterService: ChangelogWriterService;
  /** Reads `release-please-config.json`. */
  releaseConfigService: ReleaseConfigService;
  /** Reads `.release-please-manifest.json`. */
  releaseManifestService: ReleaseManifestService;
  /** Places the SDK on the ladder. */
  maturityLadderService: MaturityLadderService;
}
