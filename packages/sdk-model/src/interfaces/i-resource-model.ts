import type { IMethodModel } from './i-method-model.js';

/**
 * One resource of the SDK, such as `client.accounts` (F6).
 */
export interface IResourceModel {
  /** The snake_case name from the config, for example `accounts`. A target writer cases it. */
  name: string;
  /** The methods, in the config's source order. */
  methods: readonly IMethodModel[];
  /** Nested resources, in the config's source order. Always empty in M0. */
  subresources: readonly IResourceModel[];
}
