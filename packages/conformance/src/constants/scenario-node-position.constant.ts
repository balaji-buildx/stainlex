import type { ISourcePosition } from '@stainlex/source-positions';

import type { IScenarioSource } from '../interfaces/i-scenario-source.js';

/**
 * Writes a node's segments with `/` separators, as Ajv writes instance paths.
 *
 * @param segments - one string per mapping key or sequence index, from the root.
 * @returns the pointer, such as `/calls/0/mode`.
 */
export const toNodePointer = (segments: readonly string[]): string => `/${segments.join('/')}`;

/**
 * Finds where a scenario refusal is reported: the node `segments` names or, when the file has no such
 * node (a missing key), its nearest present ancestor, or else the start of the file.
 *
 * @param source - the parsed scenario file.
 * @param segments - the node the refusal is about.
 * @returns the position to report.
 */
export function resolveNodePosition(
  source: IScenarioSource,
  segments: readonly string[],
): ISourcePosition {
  for (let length = segments.length; length > 0; length -= 1) {
    const position = source.parsed.positionOf(segments.slice(0, length));
    if (position !== null) {
      return position;
    }
  }
  return { file: source.path, line: 1, column: 1 };
}
