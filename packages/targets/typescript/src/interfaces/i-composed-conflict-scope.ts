import type { IModelDefinition } from '@stainlex/sdk-model';

import type { ITypeRenderer } from './i-type-renderer.js';

/**
 * What `ComposedTypeService` resolves a composition's parts against: every declared model by name,
 * and the writer that spells a property's type, which two parts must give alike.
 */
export interface IComposedConflictScope {
  /** Every declared model of the SDK model, by name. */
  definitions: ReadonlyMap<string, IModelDefinition>;
  /** Writes a property's type. */
  renderer: ITypeRenderer;
}
