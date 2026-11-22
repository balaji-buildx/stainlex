import type { IClock } from '@stainlex/writer-kit';

import {
  breakingChangesHeading,
  releaseTagPrefix,
  shortHashLength,
} from '../constants/changelog.constant.js';
import { breakingChangeFooterKeys } from '../constants/release-commits.constant.js';
import type { IChangelogCommit } from '../interfaces/i-changelog-commit.js';
import type { IChangelogRelease } from '../interfaces/i-changelog-release.js';

/**
 * Code spans stay as written; a lone `<` or `>` outside them is escaped. This is release-please's
 * `htmlEscape` (`changelog-notes/default.ts:128-132@ea20bc26`).
 */
const htmlEscapePattern = /``[^`].*[^`]``|`[^`]*`|<|>/g;

/** A breaking-change note's own pull-request reference, linked once (`changelog-notes/default.ts:118-126@ea20bc26`). */
const noteIssuePattern = /\(#(\d+)\)/;

/** A pull-request reference in a subject. It matches the observed entries; the preset's source is not pinned. */
const subjectIssuePattern = /#(\d+)/g;

/**
 * Writes one release's `CHANGELOG.md` section in the form the observed Stainless repositories
 * have (F38; release workflow observed, §4).
 *
 * @remarks
 * The section is `## <version> (<date>)`, the `Full Changelog:` compare line, the breaking-change
 * list when a commit is breaking, then one group per visible section in the config's order. The
 * date is the clock's, in UTC, which is UNCONFIRMED as the zone Stainless uses.
 *
 * Observed in the pinned changelogs: one blank line before the breaking list and the first group,
 * two between later groups, an entry per commit as `* **scope:** subject (#pr) ([abc1234](commit))`,
 * a group's entries ordered by their leading text (see `sortEntries`), a breaking note
 * with no commit link, and the notes in the order of the commits.
 *
 * UNCONFIRMED (no pinned source, no observation): the sort's treatment of case and ties beyond the
 * fixtures; a commit of a type that is in no section is left out; a hidden commit that is breaking
 * is listed in the breaking list only; a continuation line of a breaking footer is written as given;
 * the compare line of a first release is left out; a release with no visible commit is a heading
 * and a compare line (observed once, `hypeman-ts` 0.2.2).
 */
export class ChangelogWriterService {
  /**
   * @param clock - the only source of the heading's date (P3).
   */
  constructor(private readonly clock: IClock) {}

  /**
   * Writes the section for a release.
   *
   * @param release - the version, tags, repository, sections and commits.
   * @returns the section, with no trailing newline: the caller joins sections with one blank line.
   */
  writeSection(release: IChangelogRelease): string {
    const date = this.clock.now().toISOString().slice(0, 10);
    const header = [`## ${release.version} (${date})`];
    if (release.previousVersion !== null) {
      header.push(this.formatCompareLine(release, release.previousVersion));
    }
    let text = header.join('\n\n');
    const breaking = this.formatBreakingList(release);
    if (breaking !== null) {
      text += `\n\n${breaking}`;
    }
    const [firstGroup, ...laterGroups] = this.formatGroups(release);
    if (firstGroup !== undefined) {
      text += `\n\n${firstGroup}`;
    }
    return text + laterGroups.map((group) => `\n\n\n${group}`).join('');
  }

  /**
   * Writes the compare line.
   *
   * @param release - the release.
   * @param previousVersion - the version the link compares from.
   * @returns `Full Changelog: [v1.30.0...v1.31.0](<repository>/compare/v1.30.0...v1.31.0)`.
   */
  private formatCompareLine(release: IChangelogRelease, previousVersion: string): string {
    const prefix = release.includeVInTag ? releaseTagPrefix : '';
    const range = `${prefix}${previousVersion}...${prefix}${release.version}`;
    return `Full Changelog: [${range}](${release.repositoryUrl}/compare/${range})`;
  }

  /**
   * Writes the breaking-change list.
   *
   * @param release - the release.
   * @returns the heading and one `* ` note per `BREAKING CHANGE` footer of each breaking commit, in commit order; `null` when none is breaking.
   */
  private formatBreakingList(release: IChangelogRelease): string | null {
    const notes = release.commits
      .filter((commit) => commit.isBreaking)
      .flatMap((commit) => this.formatBreakingNotes(release, commit));
    return notes.length === 0 ? null : [`### ${breakingChangesHeading}`, '', ...notes].join('\n');
  }

  /**
   * Writes the breaking notes of one commit: one per `BREAKING CHANGE` footer, or the subject when there is
   * none. This keeps every note, as the pinned oracle does (`changelog-notes/default.ts:80-88` maps every
   * note titled `BREAKING CHANGE`). How the unpinned commit parser splits several footers into notes is
   * UNCONFIRMED.
   *
   * @param release - the release.
   * @param commit - a breaking commit.
   * @returns `* **scope:** text` per note, with no commit link.
   */
  private formatBreakingNotes(release: IChangelogRelease, commit: IChangelogCommit): string[] {
    const footerTexts = commit.footers
      .filter((footer) => breakingChangeFooterKeys.includes(footer.key))
      .map((footer) => footer.value);
    const texts = footerTexts.length === 0 ? [commit.description] : footerTexts;
    return texts.map((text) => {
      const linked = text.replace(noteIssuePattern, `([#$1](${release.repositoryUrl}/issues/$1))`);
      return `* ${this.formatScope(commit)}${linked}`;
    });
  }

  /**
   * Writes the groups of the visible sections.
   *
   * @param release - the release.
   * @returns one block per section that has a commit, in the config's order: `### Heading` and its entries.
   */
  private formatGroups(release: IChangelogRelease): string[] {
    return release.sections
      .filter((section) => !section.hidden)
      .flatMap((section) => {
        const commits = release.commits.filter((commit) => commit.type === section.type);
        if (commits.length === 0) {
          return [];
        }
        const entries = this.sortEntries(commits).map((commit) =>
          this.formatEntry(release, commit),
        );
        return [[`### ${section.section}`, '', ...entries].join('\n')];
      });
  }

  /**
   * Orders a group's commits by the text that leads their entries: `scope: subject`, or the subject
   * alone when there is no scope, compared lower-cased by code unit. So `internal/client:` precedes
   * `internal:`, and `improve` falls between `client:` and `sdk:` (every pinned changelog shows
   * this order; the sort's source is not pinned).
   *
   * @param commits - the group's commits, in the caller's order.
   * @returns a sorted copy; commits with equal text keep the caller's order.
   */
  private sortEntries(commits: readonly IChangelogCommit[]): IChangelogCommit[] {
    const keyOf = (commit: IChangelogCommit): string =>
      `${commit.scope ?? ''}${commit.description}`.toLowerCase();
    return [...commits].sort((left, right) => {
      const [leftKey, rightKey] = [keyOf(left), keyOf(right)];
      if (leftKey === rightKey) {
        return 0;
      }
      return leftKey < rightKey ? -1 : 1;
    });
  }

  /**
   * Writes one entry.
   *
   * @param release - the release.
   * @param commit - a commit of a visible type.
   * @returns `* **scope:** subject ([abc1234](<repository>/commit/<sha>))`.
   */
  private formatEntry(release: IChangelogRelease, commit: IChangelogCommit): string {
    const subject = commit.description
      .replace(htmlEscapePattern, (match) => this.escapeAngleBracket(match))
      .replace(subjectIssuePattern, `[#$1](${release.repositoryUrl}/issues/$1)`);
    const link = `[${commit.sha.slice(0, shortHashLength)}](${release.repositoryUrl}/commit/${commit.sha})`;
    return `* ${this.formatScope(commit)}${subject} (${link})`;
  }

  /**
   * Escapes a match of {@link htmlEscapePattern}.
   *
   * @param match - a code span, `<` or `>`.
   * @returns the code span unchanged, or the bracket as an entity.
   */
  private escapeAngleBracket(match: string): string {
    if (match.length > 1) {
      return match;
    }
    return match === '<' ? '&lt;' : '&gt;';
  }

  /**
   * Writes a commit's scope as it leads an entry.
   *
   * @param commit - the commit.
   * @returns `**scope:** `, or an empty string for a commit with no scope.
   */
  private formatScope(commit: IChangelogCommit): string {
    return commit.scope === null ? '' : `**${commit.scope}:** `;
  }
}
