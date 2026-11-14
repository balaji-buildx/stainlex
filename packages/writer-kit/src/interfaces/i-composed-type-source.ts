import type { IObjectTypeReference } from '@stainlex/sdk-model';

/**
 * What a composed type is made of: its own properties, the type of its extra properties, the
 * declared models it composes through `allOf`, the parts no object can merge, and what it says of
 * its properties as a whole. An object type
 * reference, a declared model and a params type all have these, so the composition and index
 * signature writers take this one shape.
 */
export type IComposedTypeSource = Pick<
  IObjectTypeReference,
  | 'properties'
  | 'additionalProperties'
  | 'isClosed'
  | 'composedModels'
  | 'unmergedTypes'
  | 'objectConstraints'
>;
