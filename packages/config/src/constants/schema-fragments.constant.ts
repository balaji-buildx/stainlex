import type { SchemaObject } from 'ajv';

/**
 * The languages a `skip` or `only` list may name, in the order the config reference lists them.
 *
 * @remarks
 * Declared once for every section schema that accepts a language list.
 */
export const languageNames: readonly string[] = [
  'node',
  'typescript',
  'python',
  'go',
  'java',
  'kotlin',
  'ruby',
  'terraform',
  'cli',
  'php',
  'csharp',
  'sql',
  'http',
  'openapi',
];

/** The ISO 8601 duration form of a duration value, such as `PT60S`. */
export const durationPattern = String.raw`^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+(\.\d+)?S)?)?$`;

/**
 * A duration written as milliseconds or as an ISO 8601 duration such as `PT60S`.
 *
 * @remarks
 * One schema with a union `type`, so a bad value is one finding rather than one per alternative.
 * `pattern` applies only to the string form and `minimum` only to the number form.
 */
export const durationSchema: SchemaObject = {
  type: ['number', 'string'],
  minimum: 0,
  pattern: durationPattern,
  description: 'A duration: milliseconds, or an ISO 8601 duration such as PT60S.',
};

/**
 * A string-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const text = (description: string): SchemaObject => ({ type: 'string', description });

/**
 * A boolean-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const flag = (description: string): SchemaObject => ({ type: 'boolean', description });

/**
 * A whole-number-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const whole = (description: string): SchemaObject => ({ type: 'integer', description });

/**
 * A number-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const real = (description: string): SchemaObject => ({ type: 'number', description });

/**
 * A key whose value is any YAML value, because the reference gives it no narrower type.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const anything = (description: string): SchemaObject => ({ description });

/**
 * A string key limited to a set of values.
 *
 * @param values - the accepted values.
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const choice = (values: readonly string[], description: string): SchemaObject => ({
  type: 'string',
  enum: [...values],
  description,
});

/**
 * A key holding a list of strings.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 */
export const textList = (description: string): SchemaObject => ({
  type: 'array',
  items: { type: 'string' },
  description,
});

/**
 * A key whose value may be written in any of several types, as the YAML allows ("boolean or
 * object", "string or list").
 *
 * @param types - the accepted JSON Schema types.
 * @param description - what the key does, in stainlex's own words.
 * @param keywords - further keywords that apply to the object or array form.
 * @returns the schema node.
 */
export const either = (
  types: readonly string[],
  description: string,
  keywords: SchemaObject = {},
): SchemaObject => ({ type: [...types], ...keywords, description });

/**
 * A mapping with documented keys. It stays open (ruling R3): a key it does not list is reported by
 * the key-ownership registry, never rejected here.
 *
 * @param description - what the mapping holds, in stainlex's own words.
 * @param properties - the documented keys.
 * @param required - the keys the reference marks as required.
 * @returns the schema node.
 */
export const group = (
  description: string,
  properties: SchemaObject,
  required: readonly string[] = [],
): SchemaObject => ({
  type: 'object',
  additionalProperties: true,
  ...(required.length > 0 ? { required: [...required] } : {}),
  properties,
  description,
});

/**
 * A mapping from names the user chooses to one shape.
 *
 * @param entry - the schema every value must satisfy.
 * @param description - what the mapping holds, in stainlex's own words.
 * @returns the schema node.
 */
export const mapOf = (entry: SchemaObject, description: string): SchemaObject => ({
  type: 'object',
  additionalProperties: entry,
  description,
});

/**
 * A key a user can write as a bare name or as a full object.
 *
 * @param description - what the key does, in stainlex's own words.
 * @param objectForm - the object form.
 * @returns the schema node.
 * @remarks
 * `anyOf` rather than a union `type`, so a value of neither form reports each form it missed.
 */
export const nameOrObject = (description: string, objectForm: SchemaObject): SchemaObject => ({
  anyOf: [{ type: 'string' }, objectForm],
  description,
});
