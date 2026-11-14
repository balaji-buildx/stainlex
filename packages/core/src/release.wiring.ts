import {
  ChangelogWriterService,
  ConventionalCommitService,
  MaturityLadderService,
  ReleaseConfigService,
  ReleaseJsonService,
  ReleaseManifestService,
  VersionRulesService,
} from '@stainlex/release';
import { GitCommitReaderService, GitRepositoryService } from '@stainlex/repo';
import type { YamlSourceService } from '@stainlex/source-positions';
import type { IClock } from '@stainlex/writer-kit';

import type { IPipelineParts } from './interfaces/i-pipeline-parts.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import type { BuildService } from './services/build.service.js';
import { ReleaseStatusService } from './services/release-status.service.js';

/**
 * Binds `releaseStatus` to `ReleaseStatusService`, over the release package's services and the
 * build's lint pass.
 *
 * @param pipelineParts - the shared diagnostics module and the child-process service git runs through.
 * @param buildService - runs the lint pass the maturity ladder reads.
 * @param yamlSourceService - locates the release config's findings in its file.
 * @param clock - the one time source, which dates the changelog heading (P3).
 * @returns the pipeline method.
 */
export function createReleaseStatusMethod(
  pipelineParts: IPipelineParts,
  buildService: BuildService,
  yamlSourceService: YamlSourceService,
  clock: IClock,
): Pick<IStainlexCore, 'releaseStatus'> {
  const { childProcessService, diagnosticsModule } = pipelineParts;
  const releaseJsonService = new ReleaseJsonService();
  const releaseStatusService = new ReleaseStatusService({
    buildService,
    diagnosticsModule,
    gitRepositoryService: new GitRepositoryService(childProcessService, 'git'),
    conventionalCommitService: new ConventionalCommitService(
      new GitCommitReaderService(childProcessService, 'git'),
    ),
    versionRulesService: new VersionRulesService(),
    changelogWriterService: new ChangelogWriterService(clock),
    releaseConfigService: new ReleaseConfigService(releaseJsonService, yamlSourceService),
    releaseManifestService: new ReleaseManifestService(releaseJsonService),
    maturityLadderService: new MaturityLadderService(),
  });
  return { releaseStatus: (request) => releaseStatusService.releaseStatus(request) };
}
