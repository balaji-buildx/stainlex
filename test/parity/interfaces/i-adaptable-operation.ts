import type { IAdaptableParameter } from './i-adaptable-parameter.js';

/**
 * One operation of the spec, as the adaptations read it.
 */
export interface IAdaptableOperation {
  /** Its own parameters. */
  parameters?: IAdaptableParameter[];
}
