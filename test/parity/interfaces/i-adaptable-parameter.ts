import type { IAdaptableSchema } from './i-adaptable-schema.js';

/**
 * One parameter of the spec, as the adaptations read it.
 */
export interface IAdaptableParameter {
  /** Its name. */
  name: string;
  /** Where it travels: `path`, `query`, `header` or `cookie`. */
  in: string;
  /** Its schema. */
  schema?: IAdaptableSchema;
}
