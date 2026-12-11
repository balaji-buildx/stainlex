import type { IMonitorStepConfig } from './i-monitor-step-config.js';

/**
 * The steps `monitor generate` wrote for one resource, and the methods it had to leave out (F48, design §12).
 */
export interface IGenerateStepsOutcome {
  /** The steps, depth first through the resource's subresources, a `list` before its `retrieve`. */
  steps: IMonitorStepConfig[];
  /** One sentence per `list` or `retrieve` method left out, naming it and why. */
  leftOut: string[];
}
