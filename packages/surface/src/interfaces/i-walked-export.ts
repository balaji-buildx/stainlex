import type ts from 'typescript';

/**
 * One public name found by the extractor's first pass, before its declaration is described: the
 * pass collects every path first, because a type reference's text depends on the paths of all
 * exported declarations.
 */
export interface IWalkedExport {
  /** The qualified export path (see `ISurfaceExport.path`). */
  path: string;
  /** The declaration's symbol, after every alias and renaming type alias. */
  target: ts.Symbol;
  /** The name the declaration is declared under. */
  declaredName: string;
  /** See `ISurfaceExport.membersListedAt`. */
  membersListedAt: string | null;
  /** See `ISurfaceExport.isTypeOnly`. */
  isTypeOnly: boolean;
}
