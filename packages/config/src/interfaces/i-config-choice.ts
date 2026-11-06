import type { ConfigDiscoveryStep } from '../enums/config-discovery-step.enum.js';

/**
 * The config file discovery picked, and the step that picked it.
 *
 * @remarks
 * Internal to discovery: it carries the choice from the precedence check to the verbose Note, which
 * shows the path relative to the project root.
 */
export interface IConfigChoice {
  /** The config file, as an operating-system path. */
  path: string;
  /** The step that matched. */
  step: ConfigDiscoveryStep;
}
