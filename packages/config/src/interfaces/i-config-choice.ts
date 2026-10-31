import type { ConfigDiscoveryStep } from '../enums/config-discovery-step.enum.js';

/**
 * The config file discovery picked, and the step that picked it.
 */
export interface IConfigChoice {
  /** The config file, as an operating-system path. */
  path: string;
  /** The step that matched. */
  step: ConfigDiscoveryStep;
}
