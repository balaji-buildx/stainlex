import type { IParsedYaml } from '@stainlex/source-positions';

/**
 * One scenario file being loaded: where it is and what it parsed to, so every refusal can be located.
 */
export interface IScenarioSource {
  /** The file's path relative to the repository, `/`-separated. */
  path: string;
  /** The parsed file, with the position of every node. */
  parsed: IParsedYaml;
}
