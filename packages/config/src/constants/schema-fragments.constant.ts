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

/**
 * The ISO 8601 duration form of a duration value, such as `PT60S`.
 *
 * @remarks
 * Only the Terraform keys still check it here (F29). The F12 timeouts are checked by the SDK
 * model's `DurationService`, which raises `Config/InvalidDuration` (M2a task 28).
 */
const durationPattern = String.raw`^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+(\.\d+)?S)?)?$`;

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
 * An HTTP header name: one RFC 9110 §5.6.2 token, a run of letters, digits and
 * ``!#$%&'*+-.^_`|~``. It refuses the empty string and a name with a space, either of which would
 * make every request that sends the header fail.
 *
 * @remarks
 * Declared once for every key that names a header: `client_settings.idempotency.header` (F12, M2a
 * task 29), and the names of `client_settings.default_headers` and a resource's
 * `default_request_options.headers` (F10, M2a task 30). The TypeScript target checks an API key
 * sent in a cookie, whose name it writes as a header name, against it too (F11, M5c task 509),
 * through `@stainlex/sdk-model`'s re-export.
 */
export const headerNamePattern = "^[!#$%&'*+.^_`|~0-9A-Za-z-]+$";

/**
 * A mapping of HTTP header name to value, whose every name must be a {@link headerNamePattern}
 * token.
 *
 * @param description - what the headers are for, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * The values are left free, as before: only a name that no request could send is refused, as
 * `Config/SchemaViolation` at that name (M2a task 30).
 */
export const headerMap = (description: string): SchemaObject => ({
  type: 'object',
  propertyNames: { pattern: headerNamePattern },
  description,
});

/**
 * A string-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * A shorthand for the commonest property in the section schemas; it only builds a node.
 */
export const text = (description: string): SchemaObject => ({ type: 'string', description });

/**
 * A boolean-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * A shorthand that only builds a node; it adds no checking beyond `type: boolean`.
 */
export const flag = (description: string): SchemaObject => ({ type: 'boolean', description });

/**
 * A whole-number-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * A shorthand that only builds a node; it adds no checking beyond `type: integer`.
 */
export const whole = (description: string): SchemaObject => ({ type: 'integer', description });

/**
 * A number-valued key.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * A shorthand that only builds a node; it adds no checking beyond `type: number`.
 */
export const real = (description: string): SchemaObject => ({ type: 'number', description });

/**
 * A key whose value is any YAML value, because the reference gives it no narrower type.
 *
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * Used where the reference says "any" or "map" without a value type, so a real customer file is never rejected for it.
 */
export const anything = (description: string): SchemaObject => ({ description });

/**
 * A string key limited to a set of values.
 *
 * @param values - the accepted values.
 * @param description - what the key does, in stainlex's own words.
 * @returns the schema node.
 *
 * @remarks
 * Enum values are copied, so a caller cannot mutate the shared constant.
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
 *
 * @remarks
 * Items are plain strings; their meaning is described on the list.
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
 *
 * @remarks
 * Needs `allowUnionTypes` on the Ajv instance, which `createConfigModule` sets.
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
 *
 * @remarks
 * Keeps `additionalProperties: true` (ruling R3), so an undocumented key is reported by the registry, never rejected. `required` is used only for keys the schema already enforced.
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
 *
 * @remarks
 * The entry schema applies to every value, whatever its name.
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
