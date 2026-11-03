import type { IModelDefinition } from '@stainlex/sdk-model';

import type { TypePosition } from '../enums/type-position.enum.js';

/**
 * What writing a type depends on besides the type: where it is written, and the declared models,
 * which say what a model's params model is and what an interface can extend.
 *
 * @remarks
 * Built once per SDK model by `TypePositionService.buildScope`, because the writers are stateless
 * and the models are the SDK model's.
 */
export interface ITypeScope {
  /** Where the type is written. */
  position: TypePosition;
  /** Every declared model of the SDK model, by name. */
  definitions: ReadonlyMap<string, IModelDefinition>;
}
