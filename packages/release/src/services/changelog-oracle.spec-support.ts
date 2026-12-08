import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { breakingChangeFooterKeys } from '../constants/release-commits.constant.js';
import type { IChangelogCommit } from '../interfaces/i-changelog-commit.js';
import type { IChangelogRelease } from '../interfaces/i-changelog-release.js';
import type { IChangelogSection } from '../interfaces/i-changelog-section.js';
import { hashText, readPinnedHash } from './release-reference.spec-support.js';

/**
 * One release of a pinned `CHANGELOG.md`, with the input that replays it.
 *
 * The cache pins no commit messages, only the changelog files, so the commits are read back from
 * the section: each entry gives a type (its group, through the config's sections), a scope, a
 * subject, a hash and a pull-request number. Reading them back is the inverse of the rendering, so
 * the oracle proves the rendering (order, spacing, links, escaping, heading) and not the grouping.
 */
export interface IPinnedRelease {
  /** The section as the file holds it, from its `## ` heading to its last line. */
  readonly expected: string;
  /** The date in its heading, for the clock the writer reads. */
  readonly date: string;
  /** What the writer is given. */
  readonly release: IChangelogRelease;
}

/** The SDK's configuration of a pinned history, as the writer is given it. */
export interface IPinnedHistory {
  /** The fixture's directory under `test/reference`. */
  readonly fixture: string;
  /** The config's `changelog-sections`. */
  readonly sections: readonly IChangelogSection[];
}

const headingPattern = /^## (\S+) \((\d{4}-\d{2}-\d{2})\)$/;
const comparePattern =
  /^Full Changelog: \[v([^.\s][^\s[\]]*)\.\.\.v[^\s[\]]+\]\((\S+)\/compare\/\S+\)$/;
const entryPattern =
  /^\* (?:\*\*([^*]+):\*\* )?(.*?)(?: \(\[[0-9a-f]{7}\]\(\S+\/commit\/([0-9a-f]{40})\)\))?$/;
const linkedIssuePattern = /\[#(\d+)\]\([^)]*\)/g;

/**
 * Reads a fixture's `CHANGELOG.md` from the git-ignored cache, after checking its SHA-256 against
 * the one `reference.json` pins.
 *
 * @param fixture - the fixture's directory under `test/reference`.
 * @returns the file's text.
 * @throws Error when the file is not cached (run `pnpm reference:fetch <fixture>`) or its hash differs.
 */
export const readPinnedChangelog = (fixture: string): string => {
  const path = fileURLToPath(
    new URL(`../../../../test/reference/.cache/${fixture}-source/CHANGELOG.md`, import.meta.url),
  );
  const text = readFileSync(path, 'utf8');
  if (hashText(text) !== readPinnedHash(fixture, 'CHANGELOG.md')) {
    throw new Error(`${fixture}: the cached CHANGELOG.md is not the pinned file`);
  }
  return text;
};

/**
 * Splits a changelog into its release sections, newest first as the file holds them.
 *
 * @param changelog - the file's text.
 * @returns each section from its `## ` heading, with the trailing blank lines cut.
 */
export const splitReleaseSections = (changelog: string): string[] =>
  changelog
    .split(/^(?=## )/m)
    .slice(1)
    .map((section) => section.trimEnd());

/**
 * Reads a subject back to the commit message it was rendered from.
 *
 * @param text - the entry's text as rendered.
 * @returns the text with `([#N](link))` as `(#N)` and `&lt;`, `&gt;` as `<`, `>`.
 */
const readBackSubject = (text: string): string =>
  text.replace(linkedIssuePattern, '#$1').replaceAll('&lt;', '<').replaceAll('&gt;', '>');

/**
 * Reads one entry line of a group back to a commit.
 *
 * @param line - the `* ` line.
 * @param type - the group's commit type.
 * @returns the commit.
 * @throws Error when the line is not an entry.
 */
const replayEntry = (line: string, type: string): IChangelogCommit => {
  const entry = entryPattern.exec(line);
  const sha = entry?.[3];
  if (entry === null || sha === undefined) {
    throw new Error(`not a changelog entry: ${line}`);
  }
  return {
    type,
    scope: entry[1] ?? null,
    isBreaking: false,
    description: readBackSubject(entry[2] ?? ''),
    footers: [],
    sha,
  };
};

/** One `### ` group of a section: its heading line and the lines under it. */
interface ISectionGroup {
  readonly heading: string;
  readonly lines: string[];
}

const notePattern = /^\* (?:\*\*([^*]+):\*\* )?(.*)$/s;

/**
 * Reads one capture of a match.
 *
 * @param match - a successful match.
 * @param index - the capture's number.
 * @returns the capture, or an empty string when the group did not take part.
 */
const readCapture = (match: RegExpExecArray, index: number): string => match[index] ?? '';

/**
 * Adds a line to a group: an entry or note starts a line, an indented line continues the last one.
 *
 * @param group - the group the line is under.
 * @param line - the line.
 */
const appendLine = (group: ISectionGroup, line: string): void => {
  if (line.startsWith('* ')) {
    group.lines.push(line);
  } else if (line.startsWith('  ')) {
    group.lines[group.lines.length - 1] += `
${line}`;
  }
};

/**
 * Splits a section's lines after its compare line into its groups.
 *
 * @param lines - the lines.
 * @returns each group, with the lines of a note's continuation joined to the note.
 */
const splitGroups = (lines: readonly string[]): ISectionGroup[] => {
  const groups: ISectionGroup[] = [];
  for (const line of lines) {
    const group = groups.at(-1);
    if (line.startsWith('### ')) {
      groups.push({ heading: line, lines: [] });
    } else if (group !== undefined) {
      appendLine(group, line);
    }
  }
  return groups;
};

/**
 * Replays a note with no entry in any group: the changelog lists a commit of a hidden type only in
 * the breaking list.
 *
 * @param hiddenType - the type of the first hidden section.
 * @param scope - the note's scope.
 * @param text - the note's text.
 * @returns the commit.
 */
const replayHiddenCommit = (
  hiddenType: string,
  scope: string | null,
  text: string,
): IChangelogCommit => ({
  type: hiddenType,
  scope,
  isBreaking: true,
  description: text.split('\n')[0] ?? '',
  footers: [],
  sha: '0'.repeat(40),
});

/**
 * Takes the entry a breaking note names out of the entries, or replays it as a hidden commit.
 *
 * @param remaining - the entries not yet matched; the match is removed.
 * @param note - the list's `* ` line, with its continuation lines.
 * @param hiddenType - the type of the first hidden section.
 * @returns the breaking commit; its footer holds the note's text when that is not the subject.
 */
const replayNote = (
  remaining: IChangelogCommit[],
  note: string,
  hiddenType: string,
): IChangelogCommit => {
  const parsed = notePattern.exec(note);
  if (parsed === null) {
    throw new Error(`not a breaking note: ${note}`);
  }
  const scope = parsed[1] === undefined ? null : readCapture(parsed, 1);
  const text = readBackSubject(readCapture(parsed, 2));
  const index = remaining.findIndex(
    (commit) =>
      commit.scope === scope &&
      (commit.description === text || text.startsWith(`${commit.description}\n`)),
  );
  const listed = index === -1 ? [] : remaining.splice(index, 1);
  const match = listed[0] ?? replayHiddenCommit(hiddenType, scope, text);
  const footers =
    text === match.description ? [] : [{ key: breakingChangeFooterKeys[0] ?? '', value: text }];
  return { ...match, isBreaking: true, footers };
};

/**
 * Reads one release section back to the input that replays it. The commits the breaking list names
 * come first, in the list's order, as the writer keeps the notes in the commits' order.
 *
 * @param expected - the section as the file holds it.
 * @param history - the SDK's sections.
 * @returns the section, its date and the writer's input.
 * @throws Error when the section's heading, compare line or an entry is not the observed form.
 */
export const replayRelease = (expected: string, history: IPinnedHistory): IPinnedRelease => {
  const lines = expected.split('\n');
  const heading = headingPattern.exec(lines[0] ?? '');
  const compare = comparePattern.exec(lines[2] ?? '');
  if (heading === null || compare === null) {
    throw new Error(`${history.fixture}: unreadable section heading ${lines[0] ?? ''}`);
  }
  const groups = splitGroups(lines.slice(3));
  const commits = history.sections.flatMap((section) =>
    groups
      .filter((group) => group.heading === `### ${section.section}`)
      .flatMap((group) => group.lines.map((line) => replayEntry(line, section.type))),
  );
  const notes = groups
    .filter((group) => group.heading.includes('BREAKING CHANGES'))
    .flatMap((group) => group.lines);
  const hiddenType = history.sections.find((section) => section.hidden)?.type ?? '';
  const noted = notes.map((note) => replayNote(commits, note, hiddenType));
  return {
    expected,
    date: readCapture(heading, 2),
    release: {
      version: readCapture(heading, 1),
      previousVersion: readCapture(compare, 1),
      repositoryUrl: readCapture(compare, 2),
      includeVInTag: true,
      sections: history.sections,
      commits: [...noted, ...commits],
    },
  };
};
