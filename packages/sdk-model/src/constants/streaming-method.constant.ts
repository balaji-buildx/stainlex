import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';

/**
 * Whether a method streams for at least one of some targets (F14): it has a streaming model whose
 * `skip` does not leave all of them out.
 *
 * @param method - the method.
 * @param targets - the targets asked about, for example the generated ones, or `typescript`.
 * @returns `true` when one of them writes the method as a stream.
 */
export const isStreamingWritten = (
  { streaming }: IMethodModel,
  targets: readonly string[],
): boolean =>
  streaming !== null && targets.some((target) => !streaming.excludedTargets.includes(target));

/**
 * Whether any method of the SDK streams for at least one of some targets (F14), the client's own
 * or one at any depth of the resource tree.
 *
 * @param methods - the client's own methods, or a resource's.
 * @param resources - the resources below them.
 * @param targets - the targets asked about.
 * @returns `true` when one method is a stream one of them writes.
 */
export const hasStreamingMethod = (
  methods: readonly IMethodModel[],
  resources: readonly IResourceModel[],
  targets: readonly string[],
): boolean =>
  methods.some((method) => isStreamingWritten(method, targets)) ||
  resources.some((resource) =>
    hasStreamingMethod(resource.methods, resource.subresources, targets),
  );
