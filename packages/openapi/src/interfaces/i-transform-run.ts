import type { IKeyPositionIndex } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

/**
 * One run of the transform stage: where its entries sit in the config, and what receives its
 * findings.
 */
export interface ITransformRun {
  /** The key path of the entry list: `openapi.transforms`, or the deprecated `openapi.transformations`. */
  listKeyPath: string;
  /** The config's key positions, or `null` when the transforms did not come from a file. */
  configPositions: IKeyPositionIndex | null;
  /** Receives every finding. */
  collector: DiagnosticCollector;
}
