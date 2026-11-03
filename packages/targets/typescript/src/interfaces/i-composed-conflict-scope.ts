import type { ITypeRenderer } from './i-type-renderer.js';
import type { ITypeScope } from './i-type-scope.js';

/**
 * What `ComposedTypeService` resolves a composition's parts against: the scope the composed type is
 * written in, which holds every declared model by name, and the writer that spells a property's
 * type, which two parts must give alike.
 */
export interface IComposedConflictScope {
  /** Where the composed type is written, and every declared model by name. */
  typeScope: ITypeScope;
  /** Writes a property's type. */
  renderer: ITypeRenderer;
}
