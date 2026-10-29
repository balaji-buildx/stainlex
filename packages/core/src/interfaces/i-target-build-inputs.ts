import type { IStainlessConfig, ITargetOutputPath } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';
import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * Everything the write-targets stage reads.
 */
export interface ITargetBuildInputs {
  /** The SDK model: the only input of a target writer (architecture v2, goal 2). */
  model: ISdkModel;
  /** The validated config, read by the artefacts (package name, README example). */
  config: IStainlessConfig;
  /** The loaded spec, whose raw bytes become the SDK's bundled mock spec. */
  spec: ISpecDocument;
  /** The targets the config lists without `skip: true`. */
  enabledTargets: readonly string[];
  /** Where each target is written, from the workspace file. */
  targetOutputPaths: readonly ITargetOutputPath[];
}
