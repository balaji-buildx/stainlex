import { describe, expect, expectTypeOf, it } from 'vitest';

import * as releaseModule from './index.js';
import {
  VersionBump,
  VersioningStrategy,
  type IConventionalCommit,
  type ISemanticVersion,
  type IVersionRules,
} from './index.js';

describe('@stainlex/release', () => {
  it('exports the enums, the exception and the services at runtime', () => {
    expect(Object.keys(releaseModule).sort()).toEqual([
      'CommitMessageService',
      'ConventionalCommitService',
      'ExtraFilesUpdaterService',
      'NpmRegistryPublisher',
      'PypiRegistryPublisher',
      'ReleaseConfigService',
      'ReleaseDoctorEnvironmentConflictException',
      'ReleaseDoctorService',
      'ReleaseFileInvalidException',
      'ReleaseJsonService',
      'ReleaseManifestService',
      'VersionBump',
      'VersionInvalidException',
      'VersionRulesService',
      'VersioningStrategy',
      'defaultReleaseFileFormat',
      'observedChangelogCommitTypes',
      'releaseConfigFileName',
      'releaseManifestFileName',
      'rootPackagePath',
    ]);
  });

  it('exports the commit, rules and version shapes as types', () => {
    expectTypeOf<IConventionalCommit['footers'][number]['key']>().toEqualTypeOf<string>();
    expectTypeOf<IVersionRules['versioning']>().toEqualTypeOf<VersioningStrategy>();
    expectTypeOf<ISemanticVersion['preRelease']>().toEqualTypeOf<string | null>();
    expect(VersionBump.major).toBe('major');
    expect(VersioningStrategy.prerelease).toBe('prerelease');
  });
});
