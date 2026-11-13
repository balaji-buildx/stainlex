import type { IModelDefinition } from '@stainlex/sdk-model';

import type { PythonTypeSide } from '../enums/python-type-side.enum.js';

/**
 * What writing one type annotation depends on: the side it is written for and the declared models
 * a reference can name.
 */
export interface IPythonTypeScope {
  /** The side the annotation is written for. */
  side: PythonTypeSide;
  /** Every declared model the Python writer writes, by name, so a reference finds its module. */
  modelsByName: ReadonlyMap<string, IModelDefinition>;
  /** What holds the type, such as `model Item`, named when the type cannot be written. */
  subject: string;
}
