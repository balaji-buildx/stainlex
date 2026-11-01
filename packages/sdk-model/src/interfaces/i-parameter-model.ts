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
   * the last parameter of the path template is; `positional_params` replaces that list, and
   * `settings.positional_params: false` empties it (F6).
   */
  isPositional: boolean;
  /**
   * Whether the method signature requires it although the wire does not, from
   * `x-stainless-soft-required` (F6). Independent of {@link isRequired}, which is the wire's rule.
   */
  isSoftRequired: boolean;
}
