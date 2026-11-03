import type { JsonValue } from '@stainlex/config';

import type { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { QueryEncoding } from '../enums/query-encoding.enum.js';
import type { IDeprecationModel } from './i-deprecation-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * One argument of a method: a path, query, header or cookie parameter, or one property of the
 * request body.
 */
export interface IParameterModel {
  /** The name exactly as it travels on the wire. A target writer applies its own casing. */
  wireName: string;
  /**
   * The JSON pointer of the spec node it comes from, which locates findings about it: the parameter
   * (`/paths/~1items/get/parameters/0`, or `/components/parameters/Cursor` through a `$ref`), or for
   * a body field its property schema; for a body that is one parameter, the body's schema.
   */
  specPointer: string;
  /** Where the value is sent. */
  location: ParameterLocation;
  /** The parameter's type. */
  type: TypeReference;
  /**
   * How a query parameter's array or object value is written into the query string: an array
   * `comma`, an object `brackets`, the encodings Stainless's defaults send whatever `style` and
   * `explode` the spec declares (a pair that differs raises `Parameter/StyleNotHonoured`; F19).
   * `null` for a parameter outside the query, a body field, and a query parameter that is neither an
   * array nor an object.
   */
  queryEncoding: QueryEncoding | null;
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
  /**
   * A path, query, header or cookie parameter's schema `default`, or `null` when it has none. A
   * body parameter's is `null`: `x-stainless-useDefault` takes top-level parameters only.
   */
  defaultValue: JsonValue | null;
  /**
   * `x-stainless-useDefault`: the SDK sends {@link defaultValue} when the caller omits the value
   * (F19). By default an SDK never sends defaults.
   */
  isDefaultSent: boolean;
  /**
   * Its purpose in a pagination scheme, from its schema's `x-stainless-pagination-property`, or
   * `null` (F13).
   */
  paginationPurpose: string | null;
  /**
   * A body field's deprecation, as {@link IPropertyModel.deprecation}. `null` for every other
   * parameter: a parameter's own `deprecated` is not read yet.
   */
  deprecation: IDeprecationModel | null;
  /**
   * A body field's excluded targets, as {@link IPropertyModel.excludedTargets}. Empty for every other
   * parameter: a parameter's own `x-stainless-skip` is not read.
   */
  excludedTargets: readonly string[];
}
