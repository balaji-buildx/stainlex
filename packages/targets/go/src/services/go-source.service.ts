import { goCommentMarker, templateSlotLinePattern } from '../constants/go-target.constant.js';
import { UnfilledTemplateSlotException } from '../exceptions/unfilled-template-slot.exception.js';

/** One import line's path: the quoted string, after an optional local name. */
const importPathPattern = /"([^"]+)"/;

/** The widest a generated comment's text runs before its words wrap. */
const commentTextWidth = 80;

/** A standard-library import path has no dot in its first element (`net/http`, never `github.com/x`). */
const standardLibraryPattern = /^[^./]+(?:\/|$)/;

/**
 * Writes Go source the way `gofmt` lays it out, so the writer's output is canonical without running a
 * formatter (M4 task 326, checked by `test/support/gofmt-check.mts`).
 *
 * @remarks
 * Only the layouts the writer produces are covered: aligned columns, sorted import groups, wrapped
 * comments and the file header. Each follows what `gofmt` does, not a style of stainlex's own.
 */
export class GoSourceService {
  /**
   * Aligns rows of cells the way `gofmt`'s tabwriter does: a column is padded to its widest cell
   * plus one space, over each run of consecutive rows that have a cell after it.
   *
   * @param rows - the rows, each its cells in order, for example a struct's name, type and tag.
   * @param indent - what every row starts with, such as one tab.
   * @returns one line per row, with no trailing space.
   * @remarks
   * The last cell of a row is never part of a column, so a row with fewer cells ends a run: a field
   * with no tag breaks the alignment of the tags around it, as in `gofmt`. A comment line or a blank
   * line between rows ends every run, so the caller aligns each run of rows on its own.
   */
  alignColumns(rows: ReadonlyArray<readonly string[]>, indent: string): string[] {
    const widths = rows.map((row) => row.map(() => 0));
    const columnCount = Math.max(0, ...rows.map((row) => row.length));
    for (let column = 0; column < columnCount - 1; column += 1) {
      let start = 0;
      while (start < rows.length) {
        let end = start;
        while (end < rows.length && (rows[end]?.length ?? 0) > column + 1) {
          end += 1;
        }
        const run = rows.slice(start, end);
        const width = Math.max(0, ...run.map((row) => row[column]?.length ?? 0));
        run.forEach((_row, offset) => {
          const rowWidths = widths[start + offset];
          if (rowWidths !== undefined) {
            rowWidths[column] = width;
          }
        });
        start = end === start ? start + 1 : end;
      }
    }
    return rows.map(
      (row, rowIndex) =>
        `${indent}${row
          .map((cell, column) =>
            column === row.length - 1 ? cell : cell.padEnd((widths[rowIndex]?.[column] ?? 0) + 1),
          )
          .join('')}`,
    );
  }

  /**
   * Writes a comment, its words wrapped so no line's text passes 80 characters after the `// `, as
   * the reference SDK's generated comments are (H:client.go:31-32@8dd4897; the width is inferred,
   * UNCONFIRMED). A blank line in the text is a bare `//` line.
   *
   * @param text - the comment's text.
   * @param indent - what each line starts with.
   * @returns the comment's lines.
   */
  wrapComment(text: string, indent: string): string[] {
    return text.split('\n').flatMap((paragraph) => {
      const lines: string[] = [];
      let line = '';
      for (const word of paragraph.split(' ').filter((part) => part !== '')) {
        if (line !== '' && line.length + 1 + word.length > commentTextWidth) {
          lines.push(line);
          line = word;
        } else {
          line = line === '' ? word : `${line} ${word}`;
        }
      }
      lines.push(line);
      return lines.map((part) => (part === '' ? `${indent}//` : `${indent}// ${part}`));
    });
  }

  /**
   * Writes an import declaration: the standard library first, then every other path, each group
   * sorted by path, as `gofmt` sorts them.
   *
   * @param paths - the imported paths, each once.
   * @returns the declaration and one blank line, or `''` when nothing is imported.
   */
  renderImports(paths: readonly string[]): string {
    if (paths.length === 0) {
      return '';
    }
    const sorted = [...paths].sort();
    const groups = [
      sorted.filter((path) => standardLibraryPattern.test(path)),
      sorted.filter((path) => !standardLibraryPattern.test(path)),
    ].filter((group) => group.length > 0);
    const body = groups.map((group) => group.map((path) => `\t"${path}"`).join('\n')).join('\n\n');
    return `import (\n${body}\n)\n\n`;
  }

  /**
   * Sorts every group of a parenthesised import declaration by path, as `gofmt` does; a group is a
   * run of lines between blank lines.
   *
   * @param source - a Go file.
   * @returns the file with its import groups sorted; nothing else changes.
   * @remarks
   * Needed after the runtime's module path is replaced: the SDK's own path can sort differently from
   * the placeholder's against the standard library paths that share its group.
   */
  sortImportGroups(source: string): string {
    return source.replace(/^import \(\n([\s\S]*?)\n\)$/m, (_declaration, body: string) => {
      const groups = body.split('\n\n').map((group) =>
        group
          .split('\n')
          .sort((first, second) => this.compareImportLines(first, second))
          .join('\n'),
      );
      return `import (\n${groups.join('\n\n')}\n)`;
    });
  }

  /**
   * Builds `settings.file_header` as a comment block (F34): each line behind `//`, or the text as
   * written when every non-blank line already starts with `//`.
   *
   * @param fileHeader - `settings.file_header` as written, or `null` when the config sets none.
   * @param commentMarker - what opens a comment line in the file.
   * @returns the block with one final newline, or `''` when there is no header. LF only (P3).
   * @remarks
   * The same rule as the TypeScript target's `FileHeaderService`; whether Stainless wraps the text is
   * UNCONFIRMED (M2-Q32).
   */
  buildCommentBlock(fileHeader: string | null, commentMarker: string): string {
    if (fileHeader === null || fileHeader.trim() === '') {
      return '';
    }
    const lines = fileHeader.trimEnd().split(/\r?\n/);
    const isCommented = lines
      .filter((line) => line.trim() !== '')
      .every((line) => line.startsWith(commentMarker));
    const keptLines = isCommented
      ? lines.map((line) => (line.trim() === '' ? commentMarker : line.trimEnd()))
      : lines.map((line) => `${commentMarker} ${line}`.trimEnd());
    return `${keptLines.join('\n')}\n`;
  }

  /**
   * Builds the header of a generated Go file: the configured comment, then the generated-file line,
   * in the place the reference SDK's banner takes (H:client.go:1@8dd4897).
   *
   * @param fileHeader - `settings.file_header` as written, or `null`.
   * @param generatorVersion - the stainlex version generating the SDK.
   * @returns the block, a blank line, the generated-file line and a blank line.
   */
  buildFileHeader(fileHeader: string | null, generatorVersion: string): string {
    const configuredBlock = this.buildCommentBlock(fileHeader, goCommentMarker);
    const generatedLine = `// File generated from our OpenAPI spec by stainlex ${generatorVersion}.\n\n`;
    return configuredBlock === '' ? generatedLine : `${configuredBlock}\n${generatedLine}`;
  }

  /**
   * Replaces each slot line of a template (`templateSlotLinePattern`) with its slot's text.
   *
   * @param template - a runtime or driver template.
   * @param slots - the text of each slot, by name.
   * @returns the template with every slot line replaced.
   * @throws UnfilledTemplateSlotException when a slot line names a slot with no text, so a template
   *   and the writer drifting apart is a fault, never a silently empty line.
   */
  fillSlots(template: string, slots: ReadonlyMap<string, string>): string {
    return template.replace(templateSlotLinePattern, (_line, slotName: string) => {
      const text = slots.get(slotName);
      if (text === undefined) {
        throw new UnfilledTemplateSlotException(slotName);
      }
      return text;
    });
  }

  /** Orders two import lines by their path, then by the whole line (a local name). */
  private compareImportLines(first: string, second: string): number {
    const firstPath = importPathPattern.exec(first)?.[1] ?? first;
    const secondPath = importPathPattern.exec(second)?.[1] ?? second;
    if (firstPath !== secondPath) {
      return firstPath < secondPath ? -1 : 1;
    }
    return first < second ? -1 : 1;
  }
}
