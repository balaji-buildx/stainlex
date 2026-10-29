import type { IKeyPositionIndex } from './i-key-position-index.js';
import type { IResolvedEditions } from './i-resolved-editions.js';
import type { IStainlessConfig } from './i-stainless-config.js';

/**
 * The resolved inputs of one edition-switch report.
 */
export interface IEditionSwitchReportScope {
  /** The validated config, which holds the opt-out keys. */
  config: IStainlessConfig;
  /** What `EditionService.resolve` returned for this config. */
  editions: IResolvedEditions;
  /** Where the config's keys sit. */
  positions: IKeyPositionIndex;
  /**
   * The targets being generated: enabled and shipped, as
   * `UnhonouredKeyReportService.listGeneratedTargets` decides. A switch changes no generated
   * output unless its target, or for a top-level switch any target, is among them.
   */
  generatedTargets: readonly string[];
}
