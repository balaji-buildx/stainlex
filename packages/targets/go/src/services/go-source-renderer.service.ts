import type { IGoSourceFile } from '../interfaces/i-go-source-file.js';
import type { IGoStructDeclaration } from '../interfaces/i-go-struct-declaration.js';
import type { IGoStructFieldDeclaration } from '../interfaces/i-go-struct-field-declaration.js';
import type { IGoValueBlock } from '../interfaces/i-go-value-block.js';
import type { IGoValueEntry } from '../interfaces/i-go-value-entry.js';

import type { GoSourceService } from './go-source.service.js';

/** The cells a value entry fills before its trailing comment: the name, the type and the value. */
const valueCellsBeforeComment = 3;

/**
 * Lays out Go declarations exactly as `gofmt -s` does, so a generated file needs no formatter run.
 *
 * @remarks
 * The writers hand it names and text already decided (naming is not its business) and it decides
 * only layout: tabs, import groups, and the column alignment of struct fields, tags, `const` and
 * `var` entries and trailing comments, built on `GoSourceService.alignColumns`. Each rule follows
 * `go/printer` and `text/tabwriter`: a column is aligned over consecutive rows that have a cell
 * after it, and a blank line, a doc comment line or a multi-line field ends every run. Layouts it
 * does not cover (embedded fields, several names in one entry, import aliases) are not rendered here.
 * The gate is `go-source-renderer.service.spec.ts`: each golden input is byte-equal to `gofmt -s`.
 */
export class GoSourceRenderer {
  constructor(private readonly goSourceService: GoSourceService) {}

  /**
   * Renders a whole file: the package clause, the import declaration, then each declaration, with
   * one blank line between them and one trailing newline.
   *
   * @param file - the package, the imports and the declarations.
   * @returns the file's text.
   */
  renderFile(file: IGoSourceFile): string {
    const imports = this.goSourceService.renderImports(file.imports);
    const declarations = file.declarations.join('\n\n');
    return `package ${file.packageName}\n\n${imports}${declarations}\n`;
  }

  /**
   * Renders a struct type with its fields' names, types, tags and trailing comments in aligned
   * columns.
   *
   * @param struct - the struct's name, doc comment and fields.
   * @returns the declaration without a trailing newline.
   */
  renderStruct(struct: IGoStructDeclaration): string {
    const lines = [
      ...this.docLines(struct.description, ''),
      `type ${struct.name} struct {`,
      ...this.renderFieldLines(struct.fields),
      '}',
    ];
    return lines.join('\n');
  }

  /**
   * Renders a `const` or `var` block with its names, types, values and trailing comments in aligned
   * columns. The type column is kept for a run of valued entries when any of them has a type, as
   * `go/printer`'s `keepTypeColumn` decides.
   *
   * @param block - the keyword, doc comment and entries.
   * @returns the declaration without a trailing newline.
   */
  renderValueBlock(block: IGoValueBlock): string {
    const lines = [
      ...this.docLines(block.description, ''),
      `${block.keyword} (`,
      ...this.renderEntryLines(block.entries),
      ')',
    ];
    return lines.join('\n');
  }

  /** Lays out a struct's field lines, one alignment run at a time. */
  private renderFieldLines(fields: readonly IGoStructFieldDeclaration[]): string[] {
    const lines: string[] = [];
    let run: string[][] = [];
    const endRun = (): void => {
      lines.push(...this.goSourceService.alignColumns(run, '\t'));
      run = [];
    };
    for (const field of fields) {
      if (field.blankLineBefore || field.description !== null) {
        endRun();
        lines.push(...this.leadInLines(field.blankLineBefore, field.description));
      }
      const [firstLine = '', ...innerLines] = field.type.split('\n');
      if (innerLines.length === 0) {
        run.push(this.fieldCells(field));
      } else {
        run.push([field.name, firstLine]);
        endRun();
        lines.push(...this.multiLineFieldTail(field, innerLines));
      }
    }
    endRun();
    return lines;
  }

  /**
   * A single-line field's cells: name, type, then the tag and the trailing comment when present; an
   * embedded field, whose type is `''`, is its name alone (O:agency.go:52@f279718).
   */
  private fieldCells(field: IGoStructFieldDeclaration): string[] {
    const cells = field.type === '' ? [field.name] : [field.name, field.type];
    if (field.tag !== null) {
      cells.push(field.tag);
    }
    if (field.comment !== null) {
      cells.push(`// ${field.comment}`);
    }
    return cells;
  }

  /** The lines after a multi-line field's first line; its tag and comment follow the last one. */
  private multiLineFieldTail(
    field: IGoStructFieldDeclaration,
    innerLines: readonly string[],
  ): string[] {
    const tail = innerLines.map((line) => `\t${line}`);
    const suffix = [field.tag, field.comment === null ? null : `// ${field.comment}`]
      .filter((part): part is string => part !== null)
      .map((part) => ` ${part}`)
      .join('');
    return [...tail.slice(0, -1), `${tail.at(-1) ?? ''}${suffix}`];
  }

  /** Lays out a value block's entry lines, one alignment run at a time. */
  private renderEntryLines(entries: readonly IGoValueEntry[]): string[] {
    const keepType = this.keepTypeColumns(entries);
    const lines: string[] = [];
    let run: string[][] = [];
    entries.forEach((entry, index) => {
      if (entry.blankLineBefore || entry.description !== null) {
        lines.push(...this.goSourceService.alignColumns(run, '\t'));
        run = [];
        lines.push(...this.leadInLines(entry.blankLineBefore, entry.description));
      }
      run.push(this.entryCells(entry, keepType[index] ?? false));
    });
    lines.push(...this.goSourceService.alignColumns(run, '\t'));
    return lines;
  }

  /**
   * Decides, per entry, whether its type column is kept even when it has no type: it is for every
   * entry of a run of consecutive valued entries in which any entry has a type.
   */
  private keepTypeColumns(entries: readonly IGoValueEntry[]): boolean[] {
    const keep = entries.map(() => false);
    let runStart = -1;
    let runHasType = false;
    const endRun = (runEnd: number): void => {
      if (runStart >= 0 && runHasType) {
        keep.fill(true, runStart, runEnd);
      }
      runStart = -1;
    };
    entries.forEach((entry, index) => {
      if (entry.value === null) {
        endRun(index);
        return;
      }
      if (runStart < 0) {
        runStart = index;
        runHasType = false;
      }
      runHasType = runHasType || entry.type !== null;
    });
    endRun(entries.length);
    return keep;
  }

  /** An entry's cells: the name, then the type, the value and the trailing comment as `go/printer` fills them. */
  private entryCells(entry: IGoValueEntry, keepType: boolean): string[] {
    const cells = [entry.name];
    if (entry.type !== null || keepType) {
      cells.push(entry.type ?? '');
    }
    if (entry.value !== null) {
      cells.push(`= ${entry.value}`);
    }
    if (entry.comment !== null) {
      while (cells.length < valueCellsBeforeComment) {
        cells.push('');
      }
      cells.push(`// ${entry.comment}`);
    }
    return cells;
  }

  /** The lines before a member that ends the alignment run: its blank line, then its doc comment. */
  private leadInLines(blankLineBefore: boolean, description: string | null): string[] {
    return [...(blankLineBefore ? [''] : []), ...this.docLines(description, '	')];
  }

  /** A doc comment's lines, or none when there is no description. */
  private docLines(description: string | null, indent: string): string[] {
    return description === null ? [] : this.goSourceService.wrapComment(description, indent);
  }
}
