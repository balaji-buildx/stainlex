/**
 * Ajv messages that stainlex replaces with one the user can act on, keyed by Ajv keyword.
 *
 * @remarks
 * Stainlex's schemas use `not` for one thing only, `not: { type: 'null' }` on an optional key.
 * `JSONSchemaType` forces `nullable: true` on every optional property, which would let an empty
 * YAML value (`docs:`) through as `null` while the interface promises a string, so the schemas
 * forbid null explicitly. Ajv's own message for that, "must NOT be valid", says nothing useful.
 */
export const schemaErrorMessages: Readonly<Record<string, string>> = {
  not: 'must not be empty or null',
};
