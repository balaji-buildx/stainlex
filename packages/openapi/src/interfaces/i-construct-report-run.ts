import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IPointerPositionIndex } from './i-pointer-position-index.js';

/**
 * What one walk for unsupported constructs reports to and locates with.
 */
export interface IConstructReportRun {
  /** Where each node sits, for the findings' locations. */
  positions: IPointerPositionIndex;
  /** Receives the findings. */
  collector: DiagnosticCollector;
}
