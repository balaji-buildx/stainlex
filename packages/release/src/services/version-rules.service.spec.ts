import { describe, expect, it } from 'vitest';

import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import { VersionInvalidException } from '../exceptions/version-invalid.exception.js';
import type { IConventionalCommit } from '../interfaces/i-conventional-commit.js';
import type { IVersionRules } from '../interfaces/i-version-rules.js';
import { VersionRulesService } from './version-rules.service.js';

const stainlessRules: IVersionRules = {
  versioning: VersioningStrategy.prerelease,
  prereleaseWord: 'alpha',
  bumpMinorPreMajor: true,
  bumpPatchForMinorPreMajor: false,
};

function commit(type: string, isBreaking = false): IConventionalCommit {
  return { type, scope: null, isBreaking, description: 'a change', footers: [] };
}

describe('VersionRulesService', () => {
  const service = new VersionRulesService();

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

  it('advances a pre-release counter, whatever the commits, and keeps its own word', () => {
    expect(service.resolveNextVersion('0.1.0-alpha.1', [commit('fix')], stainlessRules)).toBe(
      '0.1.0-alpha.2',
    );
    expect(
      service.resolveNextVersion('0.1.0-alpha.9', [commit('feat', true)], stainlessRules),
    ).toBe('0.1.0-alpha.10');
    expect(service.resolveNextVersion('2.0.0-beta.1', [commit('feat')], stainlessRules)).toBe(
      '2.0.0-beta.2',
    );
  });

  it('returns null when no commit releases', () => {
    const none = [commit('chore'), commit('test')];

    expect(service.resolveNextVersion('1.2.3', none, stainlessRules)).toBeNull();
    expect(service.resolveNextVersion('1.2.3', [], stainlessRules)).toBeNull();
    expect(service.resolveNextVersion('0.1.0-alpha.1', none, stainlessRules)).toBeNull();
  });

  it('starts a repository with no manifest at 0.1.0-alpha.1, whatever its commits', () => {
    const beta = { ...stainlessRules, prereleaseWord: 'beta' };

    expect(service.resolveNextVersion(null, [commit('feat', true)], stainlessRules)).toBe(
      '0.1.0-alpha.1',
    );
    expect(service.resolveNextVersion(null, [], beta)).toBe('0.1.0-beta.1');
  });

  it.each(['v1.2.3', '1.2', '1.2.3-rc', '1.2.3-alpha.1.2', '1.2.3+build', ''])(
    'refuses the version %j',
    (version) => {
      expect(() => service.resolveNextVersion(version, [commit('feat')], stainlessRules)).toThrow(
        VersionInvalidException,
      );
    },
  );

  it('refuses a pre-release under the default versioning rather than guess', () => {
    const rules = { ...stainlessRules, versioning: VersioningStrategy.default };

    expect(() => service.resolveNextVersion('1.0.0-beta.1', [commit('feat')], rules)).toThrow(
      /versioning/,
    );
    expect(service.resolveNextVersion('1.0.0', [commit('feat')], rules)).toBe('1.1.0');
  });
});
