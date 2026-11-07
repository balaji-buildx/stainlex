import type { SchemaObject } from 'ajv';

import { CallMode } from '../enums/call-mode.enum.js';
import { ErrorKind } from '../enums/error-kind.enum.js';
import { FileSource } from '../enums/file-source.enum.js';
import { GapKind } from '../enums/gap-kind.enum.js';
import { RequestOrder } from '../enums/request-order.enum.js';
import { ResponseEnd } from '../enums/response-end.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import { scenarioIdPattern } from '../constants/scenario-patterns.constant.js';
import { webhookSigningSchema } from './webhook-signing.schema.js';

const text: SchemaObject = { type: 'string' };
const anyJson: SchemaObject = {};
const index: SchemaObject = { type: 'integer', minimum: 0 };
const milliseconds: SchemaObject = { type: 'integer', minimum: 0 };
const byteCount: SchemaObject = { type: 'integer', minimum: 0 };
const positiveCount: SchemaObject = { type: 'integer', minimum: 1 };
const statusCode: SchemaObject = { type: 'integer', minimum: 100, maximum: 599 };
const isTrue: SchemaObject = { const: true };
const jsonMap: SchemaObject = { type: 'object', additionalProperties: anyJson };

/** A key that a branch forbids: its error is located at the key itself. */
const forbidden = false;

/**
 * Builds a closed object schema: every key named, nothing else allowed.
 *
 * @param properties - the schema of each key.
 * @param required - the keys that must be present.
 * @returns the object schema.
 */
function closedObject(
  properties: Record<string, SchemaObject | boolean>,
  required: string[] = [],
): SchemaObject {
  return { type: 'object', additionalProperties: false, required, properties };
}

/**
 * Builds the `if`/`then`/`else` pair that makes `key` required exactly when `mode` is `modeValue`.
 *
 * @param modeValue - the call mode that needs the key.
 * @param key - the key it needs.
 * @returns the conditional schema.
 */
function requiredExactlyForMode(modeValue: CallMode, key: string): SchemaObject {
  return {
    if: { properties: { mode: { const: modeValue } } },
    then: { required: [key] },
    else: { properties: { [key]: forbidden } },
  };
}

const valueMatcherSchema: SchemaObject = {
  ...closedObject({ equals: text, present: isTrue, absent: isTrue, sameAs: index, pattern: text }),
  minProperties: 1,
  maxProperties: 1,
};

/** Header matchers are keyed by lower-case name. */
const headerMatchersSchema: SchemaObject = {
  type: 'object',
  propertyNames: { pattern: '^[^A-Z]*$' },
  additionalProperties: valueMatcherSchema,
};

/** A part's file name or content type: a value matcher without `sameAs`, which names no part. */
const partMatcherSchema: SchemaObject = {
  ...closedObject({ equals: text, present: isTrue, absent: isTrue, pattern: text }),
  minProperties: 1,
  maxProperties: 1,
};

const expectedBytesSchema = closedObject({ byteCycleSize: byteCount }, ['byteCycleSize']);

const expectedPartSchema = closedObject(
  {
    name: text,
    filename: partMatcherSchema,
    contentType: partMatcherSchema,
    text,
    bytes: expectedBytesSchema,
  },
  ['name'],
);

const expectedBodySchema: SchemaObject = {
  ...closedObject({
    json: anyJson,
    text,
    empty: isTrue,
    multipart: { type: 'array', items: expectedPartSchema },
    bytes: expectedBytesSchema,
  }),
  minProperties: 1,
  maxProperties: 1,
};

const expectedRequestSchema = closedObject(
  {
    method: text,
    path: text,
    rawQuery: text,
    query: { type: 'object', additionalProperties: valueMatcherSchema },
    headers: headerMatchersSchema,
    body: expectedBodySchema,
    responseEnd: { enum: Object.values(ResponseEnd) },
    webSocketMessages: { type: 'array', items: anyJson },
  },
  ['method', 'path'],
);

const expectedGapSchema = closedObject(
  { from: index, to: index, kind: { enum: Object.values(GapKind) }, baseMs: milliseconds },
  ['from', 'to', 'kind', 'baseMs'],
);

const expectedErrorSchema = closedObject(
  { kind: { enum: Object.values(ErrorKind) }, status: statusCode, requestID: text },
  ['kind'],
);

const expectedResponseSchema = closedObject({ status: statusCode, headers: headerMatchersSchema }, [
  'status',
]);

/**
 * `runs` nests an outcome in an outcome, so the shape refers to itself through `$defs`. `missing`
 * stands alone: a target the SDK lacks ran nothing to compare.
 */
const scenarioOutcomeSchema: SchemaObject = {
  ...closedObject({
    result: anyJson,
    error: expectedErrorSchema,
    response: expectedResponseSchema,
    runs: { type: 'array', items: { $ref: '#/$defs/outcome' } },
    missing: isTrue,
  }),
  if: { required: ['missing'] },
  then: {
    properties: { result: forbidden, error: forbidden, response: forbidden, runs: forbidden },
  },
};

const scenarioExpectationSchema = closedObject(
  {
    requests: { type: 'array', items: expectedRequestSchema },
    requestOrder: { enum: Object.values(RequestOrder) },
    gaps: { type: 'array', items: expectedGapSchema },
    outcomes: { type: 'array', items: { $ref: '#/$defs/outcome' } },
    origins: { type: 'array', items: text },
  },
  ['requests', 'outcomes'],
);

/** A close code `ws` can send: not 1004, 1005, 1006 or 1015, which are reserved (RFC 6455 §7.4.1). */
const sendableCloseCode: SchemaObject = {
  type: 'integer',
  anyOf: [
    { minimum: 1000, maximum: 1003 },
    { minimum: 1007, maximum: 1014 },
    { minimum: 3000, maximum: 4999 },
  ],
};

/**
 * Builds the schema of one WebSocket step on one side: exactly one of the given keys.
 *
 * @param lastStep - the side's own key: `terminate` on the server, `waitMs` on the client.
 * @returns the step schema.
 */
function webSocketStepSchema(lastStep: Record<string, SchemaObject>): SchemaObject {
  return {
    type: 'array',
    items: {
      ...closedObject({
        send: anyJson,
        receive: positiveCount,
        close: sendableCloseCode,
        ...lastStep,
      }),
      minProperties: 1,
      maxProperties: 1,
    },
  };
}

const scriptedBinarySchema = closedObject(
  { size: byteCount, chunkSize: positiveCount, hangAfterBytes: byteCount },
  ['size', 'chunkSize'],
);

/** The actions that take no key but `action`. */
const bareActions = [ScriptedAction.hang, ScriptedAction.resetSocket, ScriptedAction.refuse];

const scriptedResponseSchema: SchemaObject = {
  ...closedObject(
    {
      action: { enum: Object.values(ScriptedAction) },
      status: statusCode,
      headers: { type: 'object', additionalProperties: text },
      body: anyJson,
      rawBody: text,
      delayMs: milliseconds,
      chunks: { type: 'array', items: text, minItems: 1 },
      chunkDelayMs: milliseconds,
      binary: scriptedBinarySchema,
      webSocket: webSocketStepSchema({ terminate: isTrue }),
    },
    ['action'],
  ),
  allOf: [
    {
      if: { properties: { action: { const: ScriptedAction.respond } } },
      then: { required: ['status'] },
    },
    {
      if: { properties: { action: { const: ScriptedAction.delayHeaders } } },
      then: { required: ['status', 'delayMs'] },
    },
    {
      if: { properties: { action: { const: ScriptedAction.chunks } } },
      then: {
        required: ['status', 'chunks'],
        properties: { body: forbidden, rawBody: forbidden, delayMs: forbidden },
      },
      else: { properties: { chunks: forbidden, chunkDelayMs: forbidden } },
    },
    {
      if: { properties: { action: { const: ScriptedAction.binary } } },
      then: {
        required: ['status', 'binary'],
        properties: { body: forbidden, rawBody: forbidden, delayMs: forbidden },
      },
      else: { properties: { binary: forbidden } },
    },
    {
      if: { properties: { action: { const: ScriptedAction.webSocket } } },
      then: {
        required: ['webSocket'],
        properties: { status: forbidden, headers: forbidden, body: forbidden, rawBody: forbidden },
      },
      else: { properties: { webSocket: forbidden } },
    },
    {
      if: { properties: { action: { enum: bareActions } } },
      then: {
        properties: {
          status: forbidden,
          headers: forbidden,
          body: forbidden,
          rawBody: forbidden,
          delayMs: forbidden,
        },
      },
    },
    { if: { required: ['body'] }, then: { properties: { rawBody: forbidden } } },
  ],
};

const scriptedRouteSchema = closedObject(
  { method: text, path: text, responses: { type: 'array', items: scriptedResponseSchema } },
  ['method', 'path', 'responses'],
);

/**
 * A file argument's name becomes a file under `runs/<key>/files/`, so it is one path segment: no `/`
 * or `\`, and never `.` or `..`.
 */
const fileArgumentSchema = closedObject(
  {
    name: { type: 'string', pattern: String.raw`^(?!\.\.?$)[^/\\]+$` },
    type: text,
    size: byteCount,
    source: { enum: Object.values(FileSource) },
  },
  ['name', 'size', 'source'],
);

/** An `args` value: any JSON, except that an object with a `$file` key is exactly a file argument. */
const argumentValueSchema: SchemaObject = {
  if: { type: 'object', required: ['$file'] },
  then: closedObject({ $file: fileArgumentSchema }, ['$file']),
};

const scenarioCallSchema: SchemaObject = {
  ...closedObject(
    {
      target: { type: 'string', minLength: 1 },
      args: { type: 'object', additionalProperties: argumentValueSchema },
      requestOptions: jsonMap,
      mode: { enum: Object.values(CallMode) },
      abortAfterMs: milliseconds,
      concurrency: { type: 'integer', minimum: 2 },
      breakAfter: positiveCount,
      readBytes: positiveCount,
      session: webSocketStepSchema({ waitMs: milliseconds }),
      webhook: webhookSigningSchema,
    },
    ['target', 'mode'],
  ),
  allOf: [
    requiredExactlyForMode(CallMode.abortAfterMs, 'abortAfterMs'),
    requiredExactlyForMode(CallMode.concurrent, 'concurrency'),
    requiredExactlyForMode(CallMode.webSocketSession, 'session'),
    // A session opens a class with the client and the request options; it has no arguments to pass.
    {
      if: { properties: { mode: { const: CallMode.webSocketSession } } },
      then: { properties: { args: forbidden } },
    },
    // Optional on `consumeStream`, so only its absence elsewhere is checked.
    {
      if: { properties: { mode: { const: CallMode.consumeStream } } },
      else: { properties: { breakAfter: forbidden } },
    },
    {
      if: { properties: { mode: { const: CallMode.downloadToFile } } },
      else: { properties: { readBytes: forbidden } },
    },
    // The driver writes `body` and `headers` from a signing directive, which only an await call takes.
    {
      if: { properties: { mode: { const: CallMode.await } } },
      else: { properties: { webhook: forbidden } },
    },
    {
      if: { required: ['webhook'] },
      then: { properties: { args: { properties: { body: forbidden, headers: forbidden } } } },
    },
  ],
};

const divergenceSchema = closedObject(
  {
    target: { type: 'string', minLength: 1 },
    editions: { type: 'array', items: text },
    expect: scenarioExpectationSchema,
  },
  ['target', 'editions', 'expect'],
);

/**
 * The JSON Schema of one scenario file (`scenarios/<row>/<id>.yml`).
 *
 * @remarks
 * - **Closed.** Every fixed-shape object has `additionalProperties: false`, so a misspelt key is an
 *   error at that key, never a silently unchecked expectation. Maps (options, arguments, headers,
 *   matchers by name) constrain their values instead.
 * - **A type guard, not a derivation.** It is compiled with `ajv.compile<IScenario>()`, because
 *   `JSONSchemaType` cannot express the matcher unions and the mode-dependent keys (assumption 7), so
 *   it is aligned with `IScenario` by hand.
 * - A key a branch forbids is the `false` schema at that key, so its error is located at the key.
 * - The cross-checks that need more than one node (unique ids, the fixture on disk, one outcome per
 *   call, indices in bounds) are the loader's, after this schema.
 */
export const scenarioSchema: SchemaObject = {
  ...closedObject(
    {
      fixture: { type: 'string', pattern: scenarioIdPattern.source },
      description: text,
      client: closedObject({
        options: jsonMap,
        env: { type: 'object', additionalProperties: text },
      }),
      routes: { type: 'array', items: scriptedRouteSchema },
      calls: { type: 'array', items: scenarioCallSchema },
      expect: scenarioExpectationSchema,
      divergences: { type: 'array', items: divergenceSchema },
    },
    ['fixture', 'description', 'client', 'routes', 'calls', 'expect', 'divergences'],
  ),
  $defs: { outcome: scenarioOutcomeSchema },
};
