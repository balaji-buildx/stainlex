/**
 * Ajv messages that stainlex replaces with one the user can act on, keyed by Ajv keyword.
 *
 * @remarks
 * Stainlex's schemas use `not` for one thing only, `not: { type: 'null' }` on an optional key.
 * `JSONSchemaType` forces `nullable: true` on every optional property, which would let an empty
 * YAML value (`docs:`) through as `null` while the interface promises a string, so the schemas
 * forbid null explicitly. Ajv's own message for that, "must NOT be valid", says nothing useful.
 * The stainless.yml schema does not use `not`; it gets the same wording from
 * `emptyValueMessage`, which replaces any finding whose value is `null`.
 * `pattern` is used only by durations and by HTTP header names (`headerNamePattern`):
 * `client_settings.idempotency.header` (M2a task 29), and the names under
 * `client_settings.default_headers` and a resource's `default_request_options.headers` (M2a task
 * 30). Each key's description says what the format is.
 */
export const schemaErrorMessages: Readonly<Record<string, string>> = {
  not: 'must not be empty or null',
  pattern: 'is not in the expected format',
};

/**
 * What a finding says when the key is present but empty (`docs:` parses as `null`).
 *
 * @remarks
 * Applied by `ConfigValidationService` to any finding whose value is `null`, so every type shows the same sentence.
 */
export const emptyValueMessage = 'must not be empty or null';
