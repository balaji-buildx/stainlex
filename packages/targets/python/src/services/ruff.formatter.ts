import { type Diagnostic, PositionEncoding, Workspace } from '@astral-sh/ruff-wasm-nodejs';
import { FormatterFailedException, type IFormatter, type IOutputFile } from '@stainlex/writer-kit';

import { importSortRuleCode, ruffSettings } from '../constants/ruff-settings.constant.js';

/** One text edit of a ruff fix: replace from `location` to `end_location` with `content`. */
type RuffEdit = NonNullable<Diagnostic['fix']>['edits'][number];

/** A line break as Windows, old Mac or POSIX tools write it. */
const lineBreakPattern = /\r\n?/g;

/**
 * Formats generated Python in-process with ruff, through its WASM build at the version pinned in this
 * package's `package.json`, so no ruff binary is needed on the machine (F22, S10).
 *
 * @remarks
 * - The input is normalised to LF first, and ruff writes LF (`ruffSettings`), so the bytes are the
 *   same on every platform (P3).
 * - The pipeline is format, check, apply the import-sort edits, format again (task 418, ON-2): the
 *   WASM build reports a fix without applying it (task 312), so the formatter applies the edits of
 *   the import-sort rule itself, and only that rule. This is what a Stainless SDK's `scripts/format`
 *   does with `ruff check --fix` and `ruff format`
 *   (`wiki/03-stainless-reference/python-output-observed-v1-2.md`, topic 13).
 * - The workspace is built once and reused: it holds only the settings.
 * - A file ruff cannot parse is stainlex's own invalid output, so it fails with a
 *   `FormatterFailedException` naming the file, an internal fault.
 */
export class RuffFormatter implements IFormatter {
  private readonly workspace = new Workspace(ruffSettings, PositionEncoding.Utf16);

  /**
   * Formats one file.
   *
   * @param file - the file to format; any line endings.
   * @returns the same path with its imports sorted and its content formatted, LF only.
   * @throws FormatterFailedException when ruff cannot parse the file.
   */
  format(file: IOutputFile): Promise<IOutputFile> {
    const source = file.content.replace(lineBreakPattern, '\n');
    try {
      const formatted = this.workspace.format(source);
      const content = this.workspace.format(this.sortImports(file.path, formatted));
      return Promise.resolve({ path: file.path, content });
    } catch (error) {
      if (error instanceof FormatterFailedException) {
        return Promise.reject(error);
      }
      const reason = error instanceof Error ? error.message : String(error);
      return Promise.reject(new FormatterFailedException(file.path, reason));
    }
  }

  /**
   * Applies the fixes of every import-sort finding, from the last edit to the first, so an earlier
   * edit never moves a later one.
   *
   * @param path - the file's output path, named when the edits cannot be applied.
   * @param source - the LF source.
   * @returns the source with its import blocks sorted; unchanged when none is unsorted.
   * @throws FormatterFailedException when two edits overlap, which ruff's one-edit-per-block import
   *   fix never produces; splicing them would corrupt the file.
   */
  private sortImports(path: string, source: string): string {
    const lineStarts = this.listLineStarts(source);
    const toOffset = ({ row, column }: RuffEdit['location']): number =>
      (lineStarts[row - 1] ?? source.length) + column - 1;
    const edits = this.check(source)
      .filter(({ code }) => code === importSortRuleCode)
      .flatMap(({ fix }) => fix?.edits ?? [])
      .sort((first, second) => toOffset(second.location) - toOffset(first.location));
    const isOverlapping = edits.some(
      (edit, index) =>
        index > 0 &&
        toOffset(edit.end_location) > toOffset(edits[index - 1]?.location ?? edit.end_location),
    );
    if (isOverlapping) {
      throw new FormatterFailedException(path, 'ruff returned overlapping import-sort edits');
    }
    return edits.reduce(
      (text, edit) =>
        `${text.slice(0, toOffset(edit.location))}${edit.content ?? ''}${text.slice(toOffset(edit.end_location))}`,
      source,
    );
  }

  /**
   * Runs ruff's linter with the import-sort rule only.
   *
   * @param source - the LF source.
   * @returns its findings.
   * @remarks
   * The WASM typings declare `check`'s result as `any`; its shape is the package's own `Diagnostic`
   * (`ruff_wasm.d.ts`), so it is narrowed to that here, the one place the untyped value is read.
   */
  private check(source: string): readonly Diagnostic[] {
    return this.workspace.check(source) as Diagnostic[];
  }

  /**
   * Lists where each line starts, so a ruff position (1-based row and UTF-16 column) becomes a
   * string offset.
   *
   * @param source - the LF source.
   * @returns the offset of each line's first character, in line order.
   */
  private listLineStarts(source: string): number[] {
    const lineStarts = [0];
    for (const line of source.split('\n')) {
      lineStarts.push((lineStarts.at(-1) ?? 0) + line.length + 1);
    }
    return lineStarts;
  }
}
