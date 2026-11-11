import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IDiffRequest } from './i-diff-request.js';
import type { IDiffSide } from './i-diff-side.js';

/**
 * What `DiffSurfaceService` compares: the two built sides and where to report findings.
 */
export interface IDiffSurfaceRequest {
  /** The diff's request. */
  request: IDiffRequest;
  /** The side built from the base revision. */
  base: IDiffSide;
  /** The side built from the head revision. */
  head: IDiffSide;
  /** Receives every finding. */
  collector: DiagnosticCollector;
}
