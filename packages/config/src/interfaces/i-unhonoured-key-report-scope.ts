import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IConfigDocument } from './i-config-document.js';
import type { IReportedBlock } from './i-reported-block.js';

/**
 * The resolved inputs of one unhonoured-key report, passed together through its steps.
 */
export interface IUnhonouredKeyReportScope {
  /** The config being reported on. */
  document: IConfigDocument;
  /** Targets the config lists without `skip: true`, shipped or not. */
  enabledTargets: readonly string[];
  /** Targets that have a writer; any other target is skipped. */
  shippedTargets: readonly string[];
  /** Targets both enabled and shipped: the ones whose output an unhonoured key would change. */
  generatedTargets: readonly string[];
  /** Receives the findings. */
  collector: DiagnosticCollector;
  /** Every key reported as `Config/NotYetHonoured` so far, which may cover a descendant's finding. */
  reportedBlocks: IReportedBlock[];
}
