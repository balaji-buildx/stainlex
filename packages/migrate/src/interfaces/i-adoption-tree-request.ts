import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionLayout } from './i-adoption-layout.js';
import type { IAdoptionWorkspace } from './i-adoption-workspace.js';

/**
 * What `AdoptionWorkspaceService.writeRegeneratedTree` writes T1 from.
 */
export interface IAdoptionTreeRequest {
  /** The scratch clone. */
  workspace: IAdoptionWorkspace;
  /** The layout read in the clone: G0's and the integrated branch's refs. */
  layout: IAdoptionLayout;
  /** The target whose output under `workspace.outputRoot` is T1. */
  target: string;
  /** Receives `Release/ExtraFileNotUpdated` (Warning) for a release-managed file with nothing to update. */
  collector: DiagnosticCollector;
}
