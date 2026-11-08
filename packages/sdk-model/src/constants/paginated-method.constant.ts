import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';

/**
 * Whether any of the methods, or any method of the resources at any depth, returns a page (F13).
 *
 * @param methods - the methods to search, such as the client's own.
 * @param resources - the resources to search, with their sub-resources.
 */
export const hasPaginatedMethod = (
  methods: readonly IMethodModel[],
  resources: readonly IResourceModel[],
): boolean =>
  methods.some(({ pagination }) => pagination !== null) ||
  resources.some((resource) => hasPaginatedMethod(resource.methods, resource.subresources));
