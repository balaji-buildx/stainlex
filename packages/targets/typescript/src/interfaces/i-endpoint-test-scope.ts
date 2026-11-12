import type { IMethodModel } from '@stainlex/sdk-model';

import type { IResourceLocation } from './i-resource-location.js';

/**
 * The methods one endpoint test file tests, and how a test reaches them on the client.
 */
export interface IEndpointTestScope {
  /** The test file's path, for example `tests/api-resources/accounts/cards.test.ts`. */
  path: string;
  /** The expression the methods are called on, for example `client.accounts.cards`, or `client`. */
  receiver: string;
  /** The `describe` title, for example `resource cards`, or `top level methods`. */
  title: string;
  /** The methods, in the SDK model's order: only the ones the SDK writes. */
  methods: readonly IMethodModel[];
  /**
   * The resource the methods belong to when the SDK has `enable_treeshaking`: its tests then run
   * against the base class too. `null` otherwise, and for the client's own methods.
   */
  treeShakableResource: IResourceLocation | null;
}
