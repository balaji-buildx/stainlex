import type { IModelDefinition } from '@stainlex/sdk-model';

/**
 * What writing one method of a resource class reads besides the method.
 */
export interface IResourceMethodContext {
  /** Every declared model the Python writer writes, by name, so a type finds its module. */
  modelsByName: ReadonlyMap<string, IModelDefinition>;
  /** Whether the method is the async twin's (`async def`, `await`, the async transform). */
  isAsync: boolean;
}
