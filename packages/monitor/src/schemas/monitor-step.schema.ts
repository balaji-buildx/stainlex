import type { SchemaObject } from 'ajv';

import { monitorAssertionSchema } from './monitor-assertion.schema.js';
import { monitorExtractionSchema } from './monitor-extraction.schema.js';

/** A map of strings, as headers, query and form bodies are. */
export const stringMapSchema: SchemaObject = {
  type: 'object',
  additionalProperties: { type: 'string' },
};

/** A check's `name`, and the check a `use` step names (appendix A.1): lower case letters, digits and `-`. */
export const checkNamePattern = '^[a-z0-9][a-z0-9-]*$';

/** A step's timeout in milliseconds (appendix A.1 and A.2): 1 to 120000. */
export const timeoutMsSchema: SchemaObject = { type: 'integer', minimum: 1, maximum: 120000 };

/** The request methods (appendix A.2). */
const requestMethods: readonly string[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

/** Exactly one of the named keys is present. */
const exactlyOneOf = (keys: readonly string[]): SchemaObject[] =>
  keys.map((key: string) => ({ required: [key] }));

/** The body keys of a request, of which at most one may be present. */
const bodyKeys: readonly string[] = ['json', 'form', 'multipart', 'text'];

/** The schema of one multipart part (appendix A.2): `name` and `value` are required. */
const multipartPartSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'value'],
  properties: {
    name: { type: 'string', minLength: 1 },
    value: { type: 'string' },
    fileName: { type: 'string' },
    contentType: { type: 'string' },
  },
};

/** The schema of a raw request (appendix A.2): one of `url`, `path`; at most one body. */
const monitorRequestSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['method'],
  properties: {
    method: { enum: requestMethods },
    url: { type: 'string', minLength: 1 },
    path: { type: 'string', minLength: 1 },
    headers: stringMapSchema,
    basicAuth: {
      type: 'object',
      additionalProperties: false,
      required: ['username', 'password'],
      properties: { username: { type: 'string' }, password: { type: 'string' } },
    },
    query: stringMapSchema,
    json: {},
    form: stringMapSchema,
    multipart: { type: 'array', items: multipartPartSchema },
    text: { type: 'string' },
  },
  oneOf: exactlyOneOf(['url', 'path']),
  allOf: [
    {
      oneOf: [{ not: { anyOf: exactlyOneOf(bodyKeys) } }, ...exactlyOneOf(bodyKeys)],
    },
  ],
};

/** The keys a `use` step may carry: it runs another check's steps, so it asserts, extracts and scripts nothing. */
const useStepKeys: readonly string[] = ['use', 'variables', 'name', 'note'];

/**
 * The schema of one step (appendix A.2): exactly one of `request`, `call`, `pause` and `use`. `pause` is 1s to 180s.
 * `use` names another check whose steps run in its place (2026-12-12); it takes only `variables`, `name` and `note`,
 * and `variables` is refused on any other step (`dependencies`, draft-07's form of `dependentRequired`).
 */
export const monitorStepSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string' },
    note: { type: 'string' },
    request: monitorRequestSchema,
    call: { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*)*$' },
    with: { type: 'object' },
    pause: { type: 'string', pattern: '^(?:[1-9]\\d?|1[0-7]\\d|180)s$' },
    use: { type: 'string', pattern: checkNamePattern },
    variables: stringMapSchema,
    timeoutMs: timeoutMsSchema,
    assert: { type: 'array', items: monitorAssertionSchema },
    extract: { type: 'array', items: monitorExtractionSchema },
    scripts: {
      type: 'object',
      additionalProperties: false,
      properties: { before: { type: 'string' }, after: { type: 'string' } },
    },
  },
  oneOf: exactlyOneOf(['request', 'call', 'pause', 'use']),
  if: { required: ['use'] },
  then: { propertyNames: { enum: useStepKeys } },
  dependencies: { variables: ['use'] },
};
