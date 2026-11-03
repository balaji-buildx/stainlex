import type { IDerivedMethod } from './i-derived-method.js';

/**
 * The config left after pruning, written as a project the CLI can run in.
 */
export interface IPrunedProject {
  /** The methods that remain. */
  methods: IDerivedMethod[];
  /** The project directory declaring them. */
  projectPath: string;
}
