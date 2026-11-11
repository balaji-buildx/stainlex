import type { ISurfaceDeclarationIndex } from './i-surface-declaration-index.js';
import type { IUndeclaredComponentCopies } from './i-undeclared-component-copies.js';

/** The name sets a classification rule's `api.md` conditions read (see `ISurfaceClassificationRule`). */
export interface ISurfaceClassificationContext {
  /** The reference's `api.md` type names that no spec component names. */
  namesWithoutComponent: ReadonlySet<string>;
  /** The last name of every path the generated SDK exports. */
  generatedNames: ReadonlySet<string>;
  /** The generated SDK's undeclared-component copies and their holders, found by cause (OM-11). */
  undeclaredComponentCopies: IUndeclaredComponentCopies;
  /** Each SDK's export paths and the declarations they reach, for scoped path reading (review R1). */
  declarationsByPath: ISurfaceDeclarationIndex;
}
