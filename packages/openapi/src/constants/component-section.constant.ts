/**
 * Schema keywords whose value is a map or a list of schemas, so a `$ref` directly under one sits at
 * a schema position.
 */
export const schemaContainerKeys: readonly string[] = [
  'properties',
  'patternProperties',
  'allOf',
  'anyOf',
  'oneOf',
  'prefixItems',
  '$defs',
  'definitions',
  'dependentSchemas',
];

/** Keywords whose value is one schema, so a `$ref` held by one sits at a schema position. */
export const schemaValueKeys: readonly string[] = [
  'schema',
  'items',
  'additionalProperties',
  'not',
  'if',
  'then',
  'else',
  'contains',
  'propertyNames',
  'additionalItems',
  'unevaluatedItems',
  'unevaluatedProperties',
];

/**
 * Maps (a list, for `parameters`) whose entries are parameters, responses, headers or examples
 * wherever they sit, each named as the `components` section that holds its kind.
 */
export const componentMapKeys: readonly string[] = [
  'parameters',
  'responses',
  'headers',
  'examples',
];

/** The `components` sections whose kind is recognised only directly under `components`. */
export const componentsOnlySections: readonly string[] = ['schemas', 'requestBodies'];

/** The key holding an operation's request body, whose `components` section is `requestBodies`. */
export const requestBodyKey = 'requestBody';

/**
 * Matches a `discriminator.mapping` value that is a reference rather than a bare schema name: it
 * has a fragment or a path separator, or names a YAML or JSON file (`cat.yaml`).
 */
export const mappingReference = /[#/]|\.(?:ya?ml|json)$/i;
