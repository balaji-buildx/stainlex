import type { IMergeDeclaration } from './i-merge-declaration.js';

/**
 * A declaration placed in its file's outline, as the AST merge compares it 3-way (F37).
 *
 * @remarks
 * A declaration's *unit* is its text plus the whitespace before it, back to the previous sibling or
 * the container's own text, so removing or inserting a unit leaves the text around it as it was.
 * The file itself is the outline's root: a declaration with an empty key spanning the whole text.
 */
export interface IMergeNode {
  /** The declaration; for the root, the whole file with an empty key. */
  readonly declaration: IMergeDeclaration;
  /** The whole file's text, which every span indexes. */
  readonly source: string;
  /** Where the unit starts: the declaration's start less the whitespace before it. */
  readonly unitStart: number;
  /** Whether the grammar calls the declaration an import. */
  readonly isImport: boolean;
  /** The declaration's name qualified by its containers' names, joined with `.`; empty for the root. */
  readonly qualifiedName: string;
  /** The members, in the order they appear. */
  readonly children: readonly IMergeNode[];
}
