import type { IClientModel } from './i-client-model.js';
import type { IModelDefinition } from './i-model-definition.js';
import type { IResourceModel } from './i-resource-model.js';

/**
 * The language-neutral description of one SDK: the only input a target writer reads.
 *
 * @remarks
 * A target writer never reads the spec or `stainless.yml` (architecture v2, goal 2), so anything a
 * writer needs is here. Every collection is an ordered array, never a map, so two builds of the
 * same inputs are deep-equal with identical order (P3).
 *
 * Naming split: type names (`client.className`, `models[].name`, `paramsTypeName` and model type
 * references) are already PascalCase, because naming types is the normaliser's job (F7). Resource,
 * method, option and parameter names keep their config or wire spelling, and each target writer
 * cases them in its own idiom.
 */
export interface ISdkModel {
  /** The client class. */
  client: IClientModel;
  /** The top-level resources, in the config's source order. */
  resources: readonly IResourceModel[];
  /** The declared models, in the config's source order across resources. */
  models: readonly IModelDefinition[];
  /** How many spec endpoints a method is bound to, for `.stats.yml` (F6, F34). */
  configuredEndpointCount: number;
  /** The MD5 of the spec file's raw bytes, for `.stats.yml` (D24). */
  specHash: string;
  /** The MD5 of the config file's raw bytes, for `.stats.yml` (D24). */
  configHash: string;
}
