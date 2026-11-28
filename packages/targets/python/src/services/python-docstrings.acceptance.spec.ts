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

/** Where an indented class or field docstring starts. */
const docstringStart = /^ {4}"""/;

/**
 * Lists a module's class and field docstrings: each run of lines from an indented `"""` to the
 * line that closes it.
 *
 * @param content - the module's text.
 * @returns the docstrings, each joined by newlines, sorted.
 */
function listDocstrings(content: string): string[] {
  const lines = content.split('\n');
  const docstrings: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (!docstringStart.test(line)) {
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
