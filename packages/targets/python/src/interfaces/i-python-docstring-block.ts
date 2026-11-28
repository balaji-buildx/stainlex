import type { PythonDocstringBlockKind } from '../enums/python-docstring-block-kind.enum.js';

/** One block of a model or params docstring, read from the schema's `description`. */
export interface IPythonDocstringBlock {
  /** What the block is. */
  kind: PythonDocstringBlockKind;
  /**
   * The block's text, which decides whether it fits the opening line: a paragraph's or a list
   * item's words joined by single spaces (the item with its `- `), a class paragraph as written.
   */
  text: string;
  /** The lines the block is written as, unindented. */
  lines: readonly string[];
}
