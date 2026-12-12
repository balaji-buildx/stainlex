import type { IImportSite } from './i-import-site.js';
import type { IRunscopeEnvironment } from './i-runscope-environment.js';

/**
 * One Runscope environment and where it sits in the import source (`/environments/<index>`): what a merged field is
 * derived from, so its import item points at the environment that supplied it.
 */
export interface IRunscopeEnvironmentSource {
  /** The environment as read. */
  environment: IRunscopeEnvironment;
  /** Its site; `stepIndex` is `null`. */
  site: IImportSite;
}
