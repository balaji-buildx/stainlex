import type { IMergeDeclaration } from './i-merge-declaration.js';

/**
 * What the AST merge's outline builder knows about one file while it places declarations (F37).
 */
export interface IMergeOutlineContext {
  /** The file's text. */
  readonly source: string;
  /** Each declaration's members in order, keyed by the declaration; the root is the whole file. */
  readonly membersOf: ReadonlyMap<IMergeDeclaration, readonly IMergeDeclaration[]>;
  /** The declarations the grammar calls imports. */
  readonly imports: ReadonlySet<IMergeDeclaration>;
}
