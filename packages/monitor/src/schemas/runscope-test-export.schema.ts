import { Ajv, type SchemaObject, type ValidateFunction } from 'ajv';

import type { IRunscopeBucket } from '../interfaces/i-runscope-bucket.js';
import type { IRunscopeEnvironment } from '../interfaces/i-runscope-environment.js';
import type { IRunscopeTestExport } from '../interfaces/i-runscope-test-export.js';
import type { IRunscopeTestSummary } from '../interfaces/i-runscope-test-summary.js';

/** A string. */
const text: SchemaObject = { type: 'string' };

/** An array of strings. */
const textList: SchemaObject = { type: 'array', items: text };

/** A map of name to an array of strings (headers, form, args); the value shape is UNCONFIRMED. */
const listMap: SchemaObject = { type: 'object', additionalProperties: textList };

/** A map of name to a string (`initial_variables`). */
const textMap: SchemaObject = { type: 'object', additionalProperties: text };

/** An `auth` object (`IRunscopeAuth`); every key is UNCONFIRMED. */
const authSchema: SchemaObject = {
  type: 'object',
  properties: {
    auth_type: text,
    username: text,
    password: text,
    consumer_key: text,
    consumer_secret: text,
    token_secret: text,
    signature_method: text,
    access_token: text,
  },
};

/** One assertion (`IRunscopeAssertion`). */
const assertionSchema: SchemaObject = {
  type: 'object',
  required: ['source', 'comparison'],
  properties: {
    source: text,
    comparison: text,
    property: text,
    value: { type: ['string', 'number'] },
  },
};

/** One variable extraction (`IRunscopeVariable`). */
const variableSchema: SchemaObject = {
  type: 'object',
  required: ['source', 'name'],
  properties: { source: text, property: text, name: text },
};

/** One step (`IRunscopeStep`); extra keys are allowed and reported by the reader. */
const stepSchema: SchemaObject = {
  type: 'object',
  required: ['step_type'],
  properties: {
    step_type: text,
    method: text,
    url: text,
    note: text,
    body: text,
    form: listMap,
    multipart_form: {
      type: 'array',
      items: { type: 'object', properties: { name: text, value: text } },
    },
    args: listMap,
    auth: authSchema,
    headers: listMap,
    fragment: text,
    skipped: { type: 'boolean' },
    duration: { type: 'number' },
    variables: { type: 'array', items: variableSchema },
    assertions: { type: 'array', items: assertionSchema },
    scripts: {
      type: 'array',
      items: { type: 'object', required: ['value'], properties: { value: text } },
    },
    before_scripts: textList,
  },
};

/**
 * The JSON Schema of a Runscope test export (raw 10 section 1.4): known fields typed, extra fields allowed. Typed
 * `SchemaObject`; the reader also walks it to find the extra fields.
 */
export const runscopeTestExportSchema: SchemaObject = {
  type: 'object',
  required: ['name', 'steps'],
  properties: {
    name: text,
    version: { type: 'number' },
    exported_at: { type: 'number' },
    description: text,
    trigger_url: text,
    steps: { type: 'array', items: stepSchema },
  },
};

/**
 * The JSON Schema of a Runscope environment (raw 10 section 1.2): known fields typed, extra fields allowed. The
 * export's shape is UNCONFIRMED, so the one key required is `initial_variables`, the key appendix F.1 step 1 names.
 */
export const runscopeEnvironmentSchema: SchemaObject = {
  type: 'object',
  required: ['initial_variables'],
  properties: {
    id: text,
    name: text,
    initial_variables: textMap,
    script: text,
    pre_request_scripts: textList,
    post_response_scripts: textList,
    retry_on_failure: { type: 'boolean' },
    stop_on_failure: { type: 'boolean' },
    verify_ssl: { type: 'boolean' },
    preserve_cookies: { type: 'boolean' },
    parent_environment_id: text,
    headers: listMap,
    auth: authSchema,
    client_certificate: {
      type: 'object',
      properties: { certificate: text, private_key: text },
    },
    regions: textList,
    remote_agents: { type: 'array', items: { type: 'object', properties: { uuid: text } } },
    emails: {
      type: 'object',
      properties: {
        notify_on: text,
        notify_threshold: { type: 'number' },
        notify_all: { type: 'boolean' },
      },
    },
    webhooks: textList,
    integrations: {
      type: 'array',
      items: { type: 'object', properties: { integration_type: text, webhook_url: text } },
    },
  },
};

/** The API's bucket body; its keys are UNCONFIRMED (`IRunscopeBucket`). */
const runscopeBucketSchema: SchemaObject = {
  type: 'object',
  required: ['key'],
  properties: { key: text, name: text },
};

/** One entry of the API's test list; its keys are UNCONFIRMED (`IRunscopeTestSummary`). */
const runscopeTestSummarySchema: SchemaObject = {
  type: 'object',
  required: ['id'],
  properties: { id: text, name: text },
};

const ajv = new Ajv({ allowUnionTypes: true });

/** Narrows a parsed Runscope test export, or a test's detail from the API (`IRunscopeTestExport`). */
export const validateRunscopeTestExport: ValidateFunction<IRunscopeTestExport> =
  ajv.compile<IRunscopeTestExport>(runscopeTestExportSchema);

/** Narrows a parsed Runscope environment (`IRunscopeEnvironment`). */
export const validateRunscopeEnvironment: ValidateFunction<IRunscopeEnvironment> =
  ajv.compile<IRunscopeEnvironment>(runscopeEnvironmentSchema);

/** Narrows the API's list of environments of a bucket (`IRunscopeEnvironment[]`). */
export const validateRunscopeEnvironmentList: ValidateFunction<IRunscopeEnvironment[]> =
  ajv.compile<IRunscopeEnvironment[]>({ type: 'array', items: runscopeEnvironmentSchema });

/** Narrows the API's bucket body (`IRunscopeBucket`). */
export const validateRunscopeBucket: ValidateFunction<IRunscopeBucket> =
  ajv.compile<IRunscopeBucket>(runscopeBucketSchema);

/** Narrows the API's list of a bucket's tests (`IRunscopeTestSummary[]`). */
export const validateRunscopeTestSummaryList: ValidateFunction<IRunscopeTestSummary[]> =
  ajv.compile<IRunscopeTestSummary[]>({ type: 'array', items: runscopeTestSummarySchema });
