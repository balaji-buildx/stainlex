import type { IGeneratedFilesResource } from './i-generated-files-resource.js';

/**
 * The generated SDK's `beta` resource, as far as the cases use it.
 */
export interface IGeneratedBetaResource {
  /** The `beta.files` resource, from M2b. */
  files?: IGeneratedFilesResource;
}
