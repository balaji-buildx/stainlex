import type { IRunscopeEnvironment } from './i-runscope-environment.js';
import type { IRunscopeTestExport } from './i-runscope-test-export.js';

/**
 * What one Runscope export file holds (F48 appendix F.1 step 1): a test export, an array of them (a bucket), or an
 * environment. The last two shapes are UNCONFIRMED (raw 10 section 1.4).
 */
export type IRunscopeExportFile =
  IRunscopeTestExport | IRunscopeTestExport[] | IRunscopeEnvironment;
