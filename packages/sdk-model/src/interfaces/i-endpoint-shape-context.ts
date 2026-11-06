import type { ISpecContext } from './i-spec-context.js';

/**
 * The resolved inputs that reading an endpoint's parts needs: the spec a `$ref` is followed in, and
 * the targets a body's media type must serve (MB-5).
 *
 * @remarks
 * `IEndpointShapeContext` is an unconfirmed name (M2b task 67). `ISchemaContext` satisfies it.
 */
export interface IEndpointShapeContext extends ISpecContext {
  /**
   * The enabled targets that have a writer (`IExtensionScanTargets.generatedTargets`): a body is
   * sent as a media type each of them may use under `x-stainless-only`, when one exists (MB-5).
   */
  generatedTargets: readonly string[];
}
