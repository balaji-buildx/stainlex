import type { DriftClass } from '../enums/drift-class.enum.js';

/**
 * One path the generator drift changes, adds or deletes, with its class.
 */
export interface IClassifiedDriftPath {
  /** The repo-relative path, `/`-separated. */
  path: string;
  /** Its class; every hunk of the file shares it. */
  driftClass: DriftClass;
}
