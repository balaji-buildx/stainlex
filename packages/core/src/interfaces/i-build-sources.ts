import type { IWorkspace } from '@stainlex/config';
import type { ISdkModelSource } from '@stainlex/sdk-model';

/**
 * The validated inputs of one run, once every stage before the SDK model has passed.
 */
export interface IBuildSources {
  /** The discovered workspace: the config and spec paths and each target's output path. */
  workspace: IWorkspace;
  /**
   * The targets the config lists without `skip: true`, in config source order; for `build --target`,
   * only the selected ones (D110).
   */
  enabledTargets: readonly string[];
  /** What the SDK model is built from: the spec, the config document and the config. */
  modelSource: ISdkModelSource;
}
