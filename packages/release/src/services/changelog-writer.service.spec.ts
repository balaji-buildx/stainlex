import type { IClock } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import {
  breakingChangesHeading,
  observedChangelogSections,
} from '../constants/changelog.constant.js';
import type { IChangelogCommit } from '../interfaces/i-changelog-commit.js';
import type { IChangelogRelease } from '../interfaces/i-changelog-release.js';
import { ChangelogWriterService } from './changelog-writer.service.js';
import {
  readPinnedChangelog,
  replayRelease,
  splitReleaseSections,
} from './changelog-oracle.spec-support.js';

/** The pinned histories 551 added the `CHANGELOG.md` of; every one uses the observed sections. */
const pinnedFixtures: readonly string[] = [
  'anthropic-sdk-go-1.31.0',
  'anthropic-sdk-python-0.90.0',
  'hypeman-go-0.21.0',
  'hypeman-ts-22f83f9d',
  'isaacus-python-12b6674c',
  'isaacus-typescript-3c85fd30',
  'knock-go-1.5.0',
];

/** How many releases of each history the oracle replays, newest first. */
const replayedReleaseCount = 3;

/** A clock the writer reads the heading's date from; the only time source (P3). */
const clockAt = (instant: string): IClock => ({ now: () => new Date(instant) });

/**
 * Releases of the pinned histories that carry a breaking-change list, one with a continuation line
 * and one whose breaking commit has no `!`-only note. Chosen from the files, not invented.
 */
const breakingReleases: ReadonlyArray<readonly [string, string]> = [
  ['anthropic-sdk-go-1.31.0', '1.0.0'],
  ['anthropic-sdk-python-0.90.0', '0.39.0'],
  ['isaacus-python-12b6674c', '0.9.0'],
];

/**
 * Releases the oracle cannot replay, per history, found by replaying every release of every history:
 * `anthropic-sdk-go` 1.27.0 and `anthropic-sdk-python` 0.87.0, 0.74.0 and 0.50.0 carry a
 * `, closes #N` after an entry, which the writer has no input for; `anthropic-sdk-python` 0.3.4 to
 * 0.3.11 predate Stainless and use release-please's own heading with the compare link in it. Not
 * divergences: the section is never written, so nothing is compared.
 */
const unreplayableCounts: ReadonlyMap<string, number> = new Map([
  ['anthropic-sdk-go-1.31.0', 1],
  ['anthropic-sdk-python-0.90.0', 11],
]);

const sha = (digit: string): string => digit.repeat(40);

const commit = (overrides: Partial<IChangelogCommit>): IChangelogCommit => ({
  type: 'feat',
  scope: null,
  isBreaking: false,
  description: 'add a thing',
  footers: [],
  sha: sha('a'),
  ...overrides,
});

const release = (commits: readonly IChangelogCommit[]): IChangelogRelease => ({
  version: '1.3.0',
  previousVersion: '1.2.0',
  repositoryUrl: 'https://github.com/acme/acme-go',
  includeVInTag: true,
  sections: observedChangelogSections,
  commits,
});

describe('ChangelogWriterService against the pinned histories', () => {
  describe.each(pinnedFixtures)('%s', (fixture) => {
    const sections = splitReleaseSections(readPinnedChangelog(fixture));

    it.each(sections.slice(0, replayedReleaseCount))(
      'reproduces its newest releases byte for byte (%#)',
      (expected) => {
        const replayed = replayRelease(expected, { fixture, sections: observedChangelogSections });

        const written = new ChangelogWriterService(
          clockAt(`${replayed.date}T00:00:00Z`),
        ).writeSection(replayed.release);

        expect(written).toBe(replayed.expected);
      },
    );
  });

  it('reproduces every other release of every history it can replay, all of them byte for byte', () => {
    const diverged: string[] = [];
    const unreplayable = new Map<string, number>();
    for (const fixture of pinnedFixtures) {
      for (const expected of splitReleaseSections(readPinnedChangelog(fixture))) {
        try {
          const replayed = replayRelease(expected, {
            fixture,
            sections: observedChangelogSections,
          });
          const written = new ChangelogWriterService(
            clockAt(`${replayed.date}T00:00:00Z`),
          ).writeSection(replayed.release);
          if (written !== expected) {
            diverged.push(`${fixture} ${expected.slice(0, expected.indexOf('\n'))}`);
          }
        } catch {
          unreplayable.set(fixture, (unreplayable.get(fixture) ?? 0) + 1);
        }
      }
    }

    expect(diverged).toEqual([]);
    expect(unreplayable).toEqual(unreplayableCounts);
  });

  it.each(pinnedFixtures)(
    '%s: every group heading is a visible section, and no hidden section ever appears',
    (fixture) => {
      const visibleHeadings = observedChangelogSections
        .filter((section) => !section.hidden)
        .map((section) => section.section);
      const headings = readPinnedChangelog(fixture)
        .split('\n')
        .filter((line) => line.startsWith('### '))
        .map((line) => line.slice('### '.length));

      expect(headings.length).toBeGreaterThan(0);
      for (const heading of headings) {
        expect([...visibleHeadings, breakingChangesHeading]).toContain(heading);
      }
    },
  );

  it.each(breakingReleases)(
    '%s: reproduces release %s with its breaking-change list first',
    (fixture, version) => {
      const expected = splitReleaseSections(readPinnedChangelog(fixture)).find((section) =>
        section.startsWith(`## ${version} (`),
      );
      expect(expected).toContain('### ⚠ BREAKING CHANGES');
      const replayed = replayRelease(expected ?? '', {
        fixture,
        sections: observedChangelogSections,
      });

      const written = new ChangelogWriterService(
        clockAt(`${replayed.date}T00:00:00Z`),
      ).writeSection(replayed.release);

      expect(written).toBe(replayed.expected);
    },
  );
});

describe('ChangelogWriterService', () => {
  const service = new ChangelogWriterService(clockAt('2026-11-14T00:00:00Z'));

  it('leaves hidden types out, and a release with only hidden commits keeps its heading and link', () => {
    const written = service.writeSection(
      release([commit({ type: 'test' }), commit({ type: 'ci', sha: sha('b') })]),
    );

    expect(written).toBe(
      '## 1.3.0 (2026-11-14)\n\n' +
        'Full Changelog: [v1.2.0...v1.3.0](https://github.com/acme/acme-go/compare/v1.2.0...v1.3.0)',
    );
  });

  it('writes the groups in section order, sorted by scope (an unscoped commit by its subject) then subject', () => {
    const written = service.writeSection(
      release([
        commit({ type: 'fix', scope: 'client', description: 'retry', sha: sha('1') }),
        commit({ scope: 'api', description: 'zeta', sha: sha('2') }),
        commit({ description: 'Beta', sha: sha('3') }),
        commit({ scope: 'api', description: 'alpha', sha: sha('4') }),
      ]),
    );

    expect(
      written
        .split('\n')
        .filter((line) => line.startsWith('###') || line.startsWith('*'))
        .map((line) => line.slice(0, 22)),
    ).toEqual([
      '### Features',
      '* **api:** alpha ([444',
      '* **api:** zeta ([2222',
      '* Beta ([3333333](http',
      '### Bug Fixes',
      '* **client:** retry ([',
    ]);
  });

  it('puts a breaking-change list before the groups, from the footer or the subject', () => {
    const written = service.writeSection(
      release([
        commit({ scope: 'api', description: 'drop v1 (#9)', isBreaking: true }),
        commit({
          type: 'fix',
          description: 'rename it',
          sha: sha('b'),
          isBreaking: true,
          footers: [{ key: 'BREAKING CHANGE', value: 'the old name is gone' }],
        }),
      ]),
    );

    expect(written).toContain(
      '### ⚠ BREAKING CHANGES\n\n' +
        '* **api:** drop v1 ([#9](https://github.com/acme/acme-go/issues/9))\n' +
        '* the old name is gone\n\n' +
        '### Features\n',
    );
  });

  it('writes one note per BREAKING CHANGE footer of a commit', () => {
    const written = service.writeSection(
      release([
        commit({
          description: 'rename it',
          isBreaking: true,
          footers: [
            { key: 'BREAKING CHANGE', value: 'first gone' },
            { key: 'Reviewed-by', value: 'someone' },
            { key: 'BREAKING-CHANGE', value: 'second gone' },
          ],
        }),
      ]),
    );

    expect(written).toContain('### ⚠ BREAKING CHANGES\n\n* first gone\n* second gone\n');
    expect(written).not.toContain('someone');
  });

  it('lists a hidden breaking commit in the list only, never in a group', () => {
    const written = service.writeSection(
      release([commit({ type: 'ci', isBreaking: true, description: 'new runner' })]),
    );

    expect(written).toContain('### ⚠ BREAKING CHANGES\n\n* new runner');
    expect(written).not.toContain('Continuous Integration');
  });

  it('escapes angle brackets outside code spans and links pull requests', () => {
    const written = service.writeSection(
      release([commit({ description: 'accept <T> and `<U>` (#12)' })]),
    );

    expect(written).toContain(
      '* accept &lt;T&gt; and `<U>` ([#12](https://github.com/acme/acme-go/issues/12)) ([aaaaaaa]',
    );
  });

  it('drops the compare line for a first release and the v for a config without it', () => {
    const first = service.writeSection({ ...release([commit({})]), previousVersion: null });
    const untagged = service.writeSection({ ...release([commit({})]), includeVInTag: false });

    expect(first).not.toContain('Full Changelog');
    expect(untagged).toContain(
      '[1.2.0...1.3.0](https://github.com/acme/acme-go/compare/1.2.0...1.3.0)',
    );
  });

  it('reads the date from the clock it was given, in UTC', () => {
    const late = new ChangelogWriterService(clockAt('2026-12-31T23:59:59Z'));

    expect(late.writeSection(release([])).startsWith('## 1.3.0 (2026-12-31)\n')).toBe(true);
  });
});
