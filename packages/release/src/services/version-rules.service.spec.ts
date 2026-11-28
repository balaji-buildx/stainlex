import { describe, expect, it } from 'vitest';

import { observedChangelogCommitTypes } from '../constants/release-commits.constant.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import { VersionInvalidException } from '../exceptions/version-invalid.exception.js';
import type { IConventionalCommit } from '../interfaces/i-conventional-commit.js';
import type { IVersionRules } from '../interfaces/i-version-rules.js';
import { VersionRulesService } from './version-rules.service.js';

/** The release-please settings every observed Stainless repo carries (release workflow observed, §2). */
const stainlessRules: IVersionRules = {
  versioning: VersioningStrategy.prerelease,
  prerelease: true,
  prereleaseType: null,
  bumpMinorPreMajor: true,
  bumpPatchForMinorPreMajor: false,
  changelogCommitTypes: observedChangelogCommitTypes,
};

function commit(type: string, isBreaking = false): IConventionalCommit {
  return { type, scope: null, isBreaking, description: 'a change', footers: [] };
}

describe('VersionRulesService', () => {
  const service = new VersionRulesService();

  it('marks every commit breaking when a break was detected, and leaves them alone when none was (577-B)', () => {
    const commits = [commit('fix'), commit('docs')];

    expect(service.applyDetectedBreaks(commits, [])).toBe(commits);
    const marked = service.applyDetectedBreaks(commits, [
      { symbol: 'typescript:A.b', reason: null },
    ]);
    expect(marked.map(({ isBreaking }) => isBreaking)).toEqual([true, true]);
    expect(service.resolveNextVersion('1.2.3', marked, stainlessRules)).toBe('2.0.0');
    expect(commits.map(({ isBreaking }) => isBreaking)).toEqual([false, false]);
  });

  it.each([
    ['1.2.3', [commit('feat')], '1.3.0'],
    ['1.2.3', [commit('fix')], '1.2.4'],
    ['1.2.3', [commit('docs')], '1.2.4'],
    ['1.2.3', [commit('fix'), commit('feat'), commit('docs')], '1.3.0'],
    ['1.3.0', [commit('fix', true)], '2.0.0'],
    ['1.3.0', [commit('feat'), commit('chore', true)], '2.0.0'],
    ['0.4.0', [commit('feat', true)], '0.5.0'],
    ['0.4.2', [commit('feat'), commit('fix')], '0.5.0'],
    ['3.2.1', [commit('fix')], '3.2.2'],
  ])('moves %s with %j to %s', (current, commits, expected) => {
    expect(service.resolveNextVersion(current, commits, stainlessRules)).toBe(expected);
  });

  it.each(['chore', 'refactor', 'perf', 'revert', 'style', 'build'])(
    'releases a patch for a %s commit, because the changelog shows it (ON-43)',
    (type) => {
      expect(service.resolveNextVersion('1.2.3', [commit(type)], stainlessRules)).toBe('1.2.4');
    },
  );

  it('counts a feature type as feat, and a hidden type toward the bump once something is visible', () => {
    const withFeature = { ...stainlessRules, changelogCommitTypes: ['feature', 'chore'] };

    expect(service.resolveNextVersion('1.2.3', [commit('feature')], withFeature)).toBe('1.3.0');
    expect(
      service.resolveNextVersion('1.2.3', [commit('chore'), commit('test', true)], stainlessRules),
    ).toBe('2.0.0');
  });

  it('releases nothing when only hidden or unlisted types are in the range', () => {
    expect(
      service.resolveNextVersion('1.2.3', [commit('test'), commit('ci')], stainlessRules),
    ).toBeNull();
    expect(service.resolveNextVersion('1.2.3', [commit('wip')], stainlessRules)).toBeNull();
    expect(service.resolveNextVersion('1.2.3', [], stainlessRules)).toBeNull();
    expect(service.resolveNextVersion('0.1.0-alpha.1', [commit('ci')], stainlessRules)).toBeNull();
  });

  it('bumps major from 0.x when bump-minor-pre-major is off', () => {
    const rules = { ...stainlessRules, bumpMinorPreMajor: false };

    expect(service.resolveNextVersion('0.4.0', [commit('feat', true)], rules)).toBe('1.0.0');
  });

  it('bumps patch for a feat before 1.0.0 when bump-patch-for-minor-pre-major is on, and a break still bumps minor', () => {
    const rules = { ...stainlessRules, bumpPatchForMinorPreMajor: true };

    expect(service.resolveNextVersion('0.4.0', [commit('feat')], rules)).toBe('0.4.1');
    expect(service.resolveNextVersion('0.4.0', [commit('feat', true)], rules)).toBe('0.5.0');
    expect(service.resolveNextVersion('1.4.0', [commit('feat')], rules)).toBe('1.5.0');
  });

  describe('a pre-release version under versioning: prerelease (prerelease.ts@ea20bc26)', () => {
    it.each([
      ['0.1.0-alpha.1', [commit('fix')], '0.1.0-alpha.2'],
      ['0.1.0-alpha.9', [commit('feat', true)], '0.1.0-alpha.10'],
      ['0.1.0-alpha.1', [commit('feat')], '0.1.0-alpha.2'],
      ['2.0.0-beta.1', [commit('feat')], '2.0.0-beta.2'],
      ['1.2.3-beta.1', [commit('fix')], '1.2.3-beta.2'],
      ['1.2.0-beta.1', [commit('feat')], '1.2.0-beta.2'],
      ['2.0.0-beta.1', [commit('fix', true)], '2.0.0-beta.2'],
      ['1.2.3-beta01', [commit('fix')], '1.2.3-beta02'],
      ['1.2.3-beta', [commit('fix')], '1.2.3-beta.1'],
    ])('moves %s with %j to %s', (current, commits, expected) => {
      expect(service.resolveNextVersion(current, commits, stainlessRules)).toBe(expected);
    });

    it('bumps the numbers and keeps the pre-release part when the lower numbers are not zero', () => {
      expect(
        service.resolveNextVersion('1.2.0-beta.1', [commit('fix', true)], stainlessRules),
      ).toBe('2.0.0-beta.1');
      expect(service.resolveNextVersion('1.2.1-beta.1', [commit('feat')], stainlessRules)).toBe(
        '1.3.0-beta.1',
      );
    });
  });

  it('starts a pre-release from a stable version only when prerelease-type is set, and drops it when prerelease is off', () => {
    const typed = { ...stainlessRules, prereleaseType: 'alpha' };

    expect(service.resolveNextVersion('1.2.3', [commit('feat')], typed)).toBe('1.3.0-alpha');
    expect(
      service.resolveNextVersion('1.2.3-alpha.1', [commit('fix')], { ...typed, prerelease: false }),
    ).toBe('1.2.3');
    expect(
      service.resolveNextVersion('1.2.3', [commit('feat')], { ...typed, prerelease: false }),
    ).toBe('1.3.0');
  });

  it('keeps the pre-release and build parts under the default versioning', () => {
    const rules = { ...stainlessRules, versioning: VersioningStrategy.default };

    expect(service.resolveNextVersion('1.0.0', [commit('feat')], rules)).toBe('1.1.0');
    expect(service.resolveNextVersion('1.0.0-beta.1+b7', [commit('feat')], rules)).toBe(
      '1.1.0-beta.1+b7',
    );
  });

  it('starts a repository with no manifest at 0.1.0-alpha.1, whatever its commits', () => {
    expect(service.resolveNextVersion(null, [commit('feat', true)], stainlessRules)).toBe(
      '0.1.0-alpha.1',
    );
    expect(service.resolveNextVersion(null, [], stainlessRules)).toBe('0.1.0-alpha.1');
  });

  it.each(['v1.2.3', '1.2', '01.2.3', '1.2.3-', '1.2.3+', ''])(
    'refuses the version %j, even when nothing would release',
    (version) => {
      expect(() => service.resolveNextVersion(version, [], stainlessRules)).toThrow(
        VersionInvalidException,
      );
    },
  );
});

describe('VersionRulesService precedence', () => {
  const service = new VersionRulesService();

  it.each([
    ['3.0.0', '1.3.0', 1],
    ['1.0.0', '1.3.0', -1],
    ['1.3.0', '1.3.0', 0],
    ['1.4.0-beta.1', '1.3.0', 1],
    ['1.3.0-beta.1', '1.3.0', -1],
    ['1.3.0-alpha.2', '1.3.0-alpha.10', -1],
    ['1.3.0-alpha', '1.3.0-alpha.1', -1],
    ['1.3.0-alpha.1', '1.3.0-beta', -1],
    ['1.3.0-1', '1.3.0-alpha', -1],
    ['1.3.0+build.2', '1.3.0+build.1', 0],
  ])('compares %s with %s as %i (semver precedence)', (left, right, expected) => {
    expect(Math.sign(service.compareVersions(left, right))).toBe(expected);
  });

  it.each([
    ['3.0.0', true],
    ['2.0.0-beta.1', true],
    ['01.0.0', false],
    ['soon', false],
    ['1.0', false],
  ])('tells whether %s is a version it can advance (%s)', (version, expected) => {
    expect(service.isValidVersion(version)).toBe(expected);
  });

  it('refuses to compare a malformed version', () => {
    expect(() => service.compareVersions('soon', '1.0.0')).toThrow(VersionInvalidException);
  });
});
