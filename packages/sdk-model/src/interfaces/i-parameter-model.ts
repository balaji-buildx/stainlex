import type { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * One argument of a method: a path, query, header or cookie parameter, or one property of the
 * request body.
 */
export interface IParameterModel {
  /** The name exactly as it travels on the wire. A target writer applies its own casing. */
  wireName: string;
  /** Where the value is sent. */
  location: ParameterLocation;
  /** The parameter's type. */
  type: TypeReference;
  /** Whether the caller must supply it. A path parameter always must. */
  isRequired: boolean;
  /**
   * Whether it is a positional argument rather than a field of the params object. By default only
   * the last parameter of the path template is (F6).
   */
  isPositional: boolean;
}
