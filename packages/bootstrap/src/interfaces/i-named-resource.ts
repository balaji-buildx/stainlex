import type { INamedMethod } from './i-named-method.js';

/**
 * One resource `init` proposes, with its methods named.
 */
export interface INamedResource {
  /** The snake_case resource name. */
  name: string;
  /** The resource's methods, in walk order. */
  methods: INamedMethod[];
  /** The nested resources, in the order the resource guess listed them. */
  subresources: INamedResource[];
}
