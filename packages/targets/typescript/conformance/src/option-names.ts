import type { IConformanceNamePair } from './interfaces/i-conformance-name-pair';
import type { IJsonObject, JsonValue } from './interfaces/i-json-value';
import type { IMappedOptions } from './interfaces/i-mapped-options';

/**
 * Renames options from neutral names to the SDK's through the name map's pairs.
 *
 * @remarks
 * Shared by the call runner and the `webSocketSession` mode, so neither imports the other.
 *
 * @param values - the options by neutral name.
 * @param pairs - the name pairs.
 * @returns the options by SDK name, and the neutral names with no pair.
 */
export function mapOptionNames(
  values: IJsonObject,
  pairs: readonly IConformanceNamePair[],
): IMappedOptions {
  const options: Record<string, JsonValue> = {};
  const unknownNames: string[] = [];

  for (const [name, value] of Object.entries(values)) {
    const pair = pairs.find((candidate) => candidate.neutral === name);

    if (pair === undefined) {
      unknownNames.push(name);
    } else {
      options[pair.target] = value;
    }
  }

  return { options, unknownNames };
}
