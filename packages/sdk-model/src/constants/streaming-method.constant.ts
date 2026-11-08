import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';

/**
 * Whether any method of the SDK streams (F14), the client's own or one at any depth of the
 * resource tree.
 *
 * @param methods - the client's own methods, or a resource's.
 * @param resources - the resources below them.
 * @returns `true` when one method has a streaming model.
 */
export const hasStreamingMethod = (
  methods: readonly IMethodModel[],
  resources: readonly IResourceModel[],
): boolean =>
  methods.some(({ streaming }) => streaming !== null) ||
  resources.some((resource) => hasStreamingMethod(resource.methods, resource.subresources));
