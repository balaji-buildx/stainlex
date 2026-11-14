import type { IReadmeExampleRequestsConfig } from '../interfaces/i-readme-example-requests-config.js';
import type { IReadmeExampleSlotConfig } from '../interfaces/i-readme-example-request-config.js';

/**
 * The `readme.example_requests` slots every target accepts, in the order the SDK model lists them
 * and the README shows them (F34). `default` comes first because every other slot inherits from it.
 *
 * @remarks
 * Source: the config reference's README table (`config-reference-readme-openapi-settings.md`). The
 * Python-only `raw_streaming_response` is not here, because it sits under
 * `readme.example_requests.python`, not beside these ({@link pythonRawStreamingSlot}). The other
 * per-language overrides stay `Config/NotYetHonoured`.
 */
export const readmeExampleSlotNames = [
  'default',
  'headline',
  'pagination',
  'errors',
  'retries',
  'nested_params',
  'http_agent',
  'raw_response',
  'timeouts',
  'default_headers',
  'streaming',
  'file_uploads',
] as const;

/** One of the `readme.example_requests` slots. */
export type ReadmeExampleSlotName = (typeof readmeExampleSlotNames)[number];

/**
 * The Python-only `readme.example_requests.python.raw_streaming_response` example (F22). The config
 * reference says only that it is a Python-only example of a raw streaming response.
 */
export const pythonRawStreamingSlot = 'raw_streaming_response';

/** A README example the SDK model resolves: a slot, or the Python raw streaming override. */
export type ReadmeExampleName = ReadmeExampleSlotName | typeof pythonRawStreamingSlot;

/**
 * Lists the config key path of a README example, below `readme.example_requests`.
 *
 * @param name - the example's name; any name but the Python override is a slot.
 * @returns `[name]` for a slot, and `['python', name]` for the Python override.
 */
export function listReadmeExampleKeyTokens(name: string): readonly string[] {
  return name === pythonRawStreamingSlot ? ['python', name] : [name];
}

/**
 * Finds what the config writes for a README example.
 *
 * @param requests - the `readme.example_requests` section, or `undefined` when the config has none.
 * @param name - the example.
 * @returns the example's own keys, or `undefined` when the config does not set it.
 */
export function findReadmeExampleConfig(
  requests: IReadmeExampleRequestsConfig | undefined,
  name: ReadmeExampleName,
): IReadmeExampleSlotConfig | undefined {
  return name === pythonRawStreamingSlot
    ? requests?.python?.raw_streaming_response
    : requests?.[name];
}

/** The forms `readme.example_types` illustrates, in schema order. */
export const readmeExampleTypeForms = [
  'object',
  'nullable',
  'enum',
  'union',
  'intersection',
] as const;

/** One of the `readme.example_types` forms. */
export type ReadmeExampleTypeForm = (typeof readmeExampleTypeForms)[number];
