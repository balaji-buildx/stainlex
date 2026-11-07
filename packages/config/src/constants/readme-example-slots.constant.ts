/**
 * The `readme.example_requests` slots every target accepts, in the order the SDK model lists them
 * and the README shows them (F34). `default` comes first because every other slot inherits from it.
 *
 * @remarks
 * Source: the config reference's README table (`config-reference-readme-openapi-settings.md`). The
 * Python-only `raw_streaming_response` and the per-language overrides are not here: they stay
 * `Config/NotYetHonoured`.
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
