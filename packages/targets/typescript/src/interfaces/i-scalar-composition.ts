import type { TypeReference } from '@stainlex/sdk-model';

/**
 * What a composition with a scalar part, or of lists only, is, as `ComposedTypeService.resolveScalarComposition`
 * decides it: a value that satisfies every part, or the reason none can be proved.
 */
export interface IScalarComposition {
  /**
   * The primitive or constant that alone satisfies every part, or `null` when the parts cannot be
   * proved satisfiable by one value.
   */
  valueType: TypeReference | null;
  /** Why no value is proved, written for a finding; `null` when `valueType` is set. */
  refusal: string | null;
}
