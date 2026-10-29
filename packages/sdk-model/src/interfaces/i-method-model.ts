import type { HttpMethod } from '../enums/http-method.enum.js';
import type { IParameterModel } from './i-parameter-model.js';
import type { TypeReference } from './i-type-reference.js';

/**
 * One SDK method, bound to exactly one spec endpoint (F6).
 */
export interface IMethodModel {
  /** The snake_case name from the config, for example `retrieve`. A target writer cases it. */
  name: string;
  /** The endpoint's HTTP method. */
  httpMethod: HttpMethod;
  /** The endpoint's path template, for example `/accounts/{account_id}`. */
  path: string;
  /**
   * Every parameter: the path, query, header and cookie parameters in spec order (path-item level
   * first; an operation-level one replaces a path-item one of the same name and location), then the
   * request body's properties in spec order.
   */
  parameters: readonly IParameterModel[];
  /**
   * The params type's name, for example `AccountCreateParams`. It is set exactly when at least one
   * parameter is not positional, and is `null` when every parameter is positional, because then no
   * params object exists.
   */
  paramsTypeName: string | null;
  /** The JSON type of the success response, or `null` when it has no JSON body. */
  responseType: TypeReference | null;
}
