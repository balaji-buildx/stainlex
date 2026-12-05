import type { IBuildRefusal } from './i-build-refusal.js';

/**
 * What building a TypeScript fixture's new SDK (`TypescriptParityRun.buildNewSdk`) left behind: the
 * project's inputs, and why no SDK was written when the build refused.
 */
export interface INewSdkBuild {
  /** The pinned spec the build read. */
  specPath: string;
  /** The project's config, as the build read it. */
  configPath: string;
  /** Why the build wrote no SDK; `null` when it wrote one. */
  refusal: IBuildRefusal | null;
}
