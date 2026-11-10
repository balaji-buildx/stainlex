import type { INamedMethod } from './i-named-method.js';
import type { INamedResource } from './i-named-resource.js';

/**
 * The resource tree `init` proposes, with every method named.
 */
export interface IMethodGuess {
  /** The top-level resources, in the order the resource guess listed them. */
  resources: INamedResource[];
  /** The methods that belong to no resource (stainlex choice), in walk order. */
  topLevelMethods: INamedMethod[];
}
