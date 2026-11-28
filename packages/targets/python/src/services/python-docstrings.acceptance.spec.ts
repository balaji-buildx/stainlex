import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { surfaceFixtures } from '../test-support/python-surface-fixtures.spec-support.js';
import {
  buildSurface,
  listPinnedFiles,
  readPinnedFile,
  readReference,
  repositoryRoot,
} from '../test-support/python-surface.spec-support.js';

/**
 * The docstrings each fixture's written `types/` modules and the pinned ones do not share, as
 * `<module> pinned only: <first text line>` or `… written only: …`, by fixture name. Every entry is
 * a description the SDK model reads from elsewhere, not a layout difference (F22, task 432 notes).
 */
const differenceLedger = JSON.parse(
  readFileSync(
    join(repositoryRoot, 'test/fixtures/target-python/surface/docstring-differences.json'),
    'utf8',
  ),
) as Readonly<Record<string, readonly string[]>>;

/**
 * The method and wrapper-property docstrings each fixture's written `resources/` modules and the
 * pinned ones do not share, as the text or the `Args:` entry that differs, by fixture name (F22,
 * task 432-M notes). The entries are compared as a set (`sortEntries`), since stainlex's keyword
 * order is not O's (the surface page's ordering gap). I's rows are its `dimensions` and `top_n`
 * entries, documented by their variant (follow-up 432-D).
 */
const methodDifferenceLedger = JSON.parse(
  readFileSync(
    join(repositoryRoot, 'test/fixtures/target-python/surface/method-docstring-differences.json'),
    'utf8',
  ),
) as Readonly<Record<string, readonly string[]>>;

/** Where an indented class or field docstring starts. */
const docstringStart = /^ {4}"""/;

/** Where a method or property docstring of a resource class starts (task 432-M). */
const memberDocstringStart = /^ {8}"""/;

/**
 * Lists a module's docstrings at one indent: each run of lines from an indented `"""` to the line
 * that closes it.
 *
 * @param content - the module's text.
 * @param start - where a docstring of the indent starts: `docstringStart` or `memberDocstringStart`.
 * @returns the docstrings, each joined by newlines, sorted.
 */
function listDocstrings(content: string, start: RegExp = docstringStart): string[] {
  const lines = content.split('\n');
  const docstrings: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!start.test(line)) {
      continue;
    }
    const isOneLine = line.trim().length > 6 && line.trimEnd().endsWith('"""');
    const end = isOneLine
      ? index
      : lines.findIndex((other, position) => position > index && other.trimEnd().endsWith('"""'));
    docstrings.push(lines.slice(index, end + 1).join('\n'));
    index = end;
  }
  return docstrings.sort();
}

/**
 * Names a docstring by its first line of text.
 *
 * @param docstring - the docstring's lines, joined.
 * @returns the first line that has text, without its quotes and indentation.
 */
function toFirstTextLine(docstring: string): string {
  const lines = docstring.split('\n').map((line) => line.replaceAll('"""', '').trim());
  return lines.find((line) => line !== '') ?? '';
}

/**
 * Counts what one list holds more often than another.
 *
 * @param from - the list read.
 * @param against - the list it is compared with.
 * @returns the entries `from` holds more often, each as often as it is extra.
 */
function listExtra(from: readonly string[], against: readonly string[]): string[] {
  const remaining = [...against];
  return from.filter((entry) => {
    const position = remaining.indexOf(entry);
    if (position === -1) {
      return true;
    }
    remaining.splice(position, 1);
    return false;
  });
}

// A is left out: its config is derived and trimmed, so its classes sit in other modules than A's,
// and its spec cannot be tied to its SHA; its layouts are pinned in python-docstring.constant.spec.ts.
const comparedFixtures = surfaceFixtures.filter(({ isTrimmedConfig }) => !isTrimmedConfig);

/**
 * How many class and field docstrings of each fixture's pinned `types/` modules are compared: all of
 * I's 178, and O's 476 less the 4 in its stale modules, which no config writes (`staleModules`). A
 * pinned module the build stops writing lowers the count, so none is skipped unnoticed.
 */
const comparedDocstringCounts: Readonly<Record<string, number>> = { isaacus: 178, onebusaway: 472 };

describe('F22 task 432: the model and params docstrings against the pinned Python SDKs', () => {
  describe.each(comparedFixtures)('$name', (fixture) => {
    const sha = readReference(fixture).tests.commit.slice(0, 7);

    it(`every written types/ module holds the pinned module's docstrings (@${sha}), the ledger's differences aside`, async () => {
      const { files } = await buildSurface(fixture, true);
      let comparedCount = 0;
      const unwrittenModules: string[] = [];
      const differences = listPinnedFiles(fixture)
        .filter((path) => path.startsWith('types/') && path.endsWith('.py'))
        .flatMap((path) => {
          const written = files?.get(`src/${fixture.packageName}/${path}`);
          if (written === undefined) {
            unwrittenModules.push(path);
            return [];
          }
          const pinned = listDocstrings(readPinnedFile(fixture, path));
          const ours = listDocstrings(written);
          comparedCount += pinned.length;
          return [
            ...listExtra(pinned, ours).map(
              (docstring) => `${path} pinned only: ${toFirstTextLine(docstring)}`,
            ),
            ...listExtra(ours, pinned).map(
              (docstring) => `${path} written only: ${toFirstTextLine(docstring)}`,
            ),
          ];
        });

      expect(unwrittenModules).toEqual(fixture.staleModules);
      expect(comparedCount).toBe(comparedDocstringCounts[fixture.name]);
      expect(differences).toEqual(differenceLedger[fixture.name]);
    });
  });
});

/**
 * How many method and wrapper-property docstrings of each fixture's pinned `resources/` modules are
 * compared, sync and async twins both counted (task 432-M).
 */
const comparedMemberDocstringCounts: Readonly<Record<string, number>> = {
  isaacus: 38,
  onebusaway: 176,
};

/** Where an `Args:` entry starts in a member docstring. */
const argumentEntryStart = /^ {10}\S/;

/**
 * Splits a member docstring into its text and its `Args:` entries, each part's lines joined.
 *
 * @param docstring - the docstring's lines, joined.
 * @returns the text up to `Args:` (all of it when it has none), then each entry.
 */
function splitMemberDocstring(docstring: string): string[] {
  const lines = docstring.split('\n');
  const argsIndex = lines.indexOf('        Args:');
  if (argsIndex === -1) {
    return [docstring];
  }
  const entries: string[][] = [];
  for (const line of lines.slice(argsIndex + 1, -1)) {
    if (argumentEntryStart.test(line)) {
      entries.push([line]);
    } else {
      entries.at(-1)?.push(line);
    }
  }
  return [
    lines.slice(0, argsIndex).join('\n'),
    ...entries.map((entry) => entry.join('\n').trimEnd()),
  ];
}

/**
 * A member docstring with its `Args:` entries sorted, so two that differ only in the order of their
 * entries (stainlex's keyword order against O's, the surface page's ordering gap) compare equal,
 * while every entry's own text is still compared.
 *
 * @param docstring - the docstring's lines, joined.
 * @returns the docstring's text and sorted entries, joined.
 */
function sortEntries(docstring: string): string {
  const [text = '', ...entries] = splitMemberDocstring(docstring);
  return entries.length === 0
    ? docstring
    : [text, '        Args:', ...entries.sort(), '        """'].join('\n');
}

describe('F22 task 432-M: the method and wrapper-property docstrings against the pinned Python SDKs', () => {
  describe.each(comparedFixtures)('$name', (fixture) => {
    const sha = readReference(fixture).tests.commit.slice(0, 7);

    it(`every written resources/ module holds the pinned module's member docstrings (@${sha}), the ledger's differences aside`, async () => {
      const { files } = await buildSurface(fixture, true);
      let comparedCount = 0;
      const differences = listPinnedFiles(fixture)
        .filter((path) => path.startsWith('resources/') && path.endsWith('.py'))
        .flatMap((path) => {
          const written = files?.get(`src/${fixture.packageName}/${path}`) ?? '';
          const pinned = listDocstrings(readPinnedFile(fixture, path), memberDocstringStart);
          const ours = listDocstrings(written, memberDocstringStart);
          comparedCount += pinned.length;
          const pinnedParts = listExtra(pinned.map(sortEntries), ours.map(sortEntries)).flatMap(
            splitMemberDocstring,
          );
          const writtenParts = listExtra(ours.map(sortEntries), pinned.map(sortEntries)).flatMap(
            splitMemberDocstring,
          );
          return [
            ...listExtra(pinnedParts, writtenParts).map(
              (part) => `${path} pinned only: ${toFirstTextLine(part)}`,
            ),
            ...listExtra(writtenParts, pinnedParts).map(
              (part) => `${path} written only: ${toFirstTextLine(part)}`,
            ),
          ];
        });

      expect(comparedCount).toBe(comparedMemberDocstringCounts[fixture.name]);
      expect(differences).toEqual(methodDifferenceLedger[fixture.name]);
    });
  });
});
