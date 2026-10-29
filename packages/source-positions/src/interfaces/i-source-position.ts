/**
 * Where a node starts in a source file.
 *
 * @remarks
 * Deliberately format-neutral: it carries no key path or JSON pointer, so the config package and the
 * openapi package can each attach their own address to the same position.
 */
export interface ISourcePosition {
  /** The file, exactly as the caller named it to `YamlSourceService.parse`. */
  file: string;
  /** 1-based line number. A CRLF file reports the same line as its LF twin. */
  line: number;
  /** 1-based column number, counted in UTF-16 code units from the first character after any BOM. */
  column: number;
}
