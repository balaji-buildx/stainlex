import type { SchemaObject } from 'ajv';

import { CallMode } from '../enums/call-mode.enum.js';
import { ErrorKind } from '../enums/error-kind.enum.js';
import { GapKind } from '../enums/gap-kind.enum.js';
import { RequestOrder } from '../enums/request-order.enum.js';
import { ScriptedAction } from '../enums/scripted-action.enum.js';
import { scenarioIdPattern } from '../constants/scenario-patterns.constant.js';

const text: SchemaObject = { type: 'string' };
const anyJson: SchemaObject = {};
const index: SchemaObject = { type: 'integer', minimum: 0 };
const milliseconds: SchemaObject = { type: 'integer', minimum: 0 };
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

/** The checks a value matcher may make, but `sameAs`. */
const valueChecks: Record<string, SchemaObject> = {
  equals: text,
  present: isTrue,
  absent: isTrue,
  pattern: text,
};

const valueMatcherSchema: SchemaObject = {
  ...closedObject({ ...valueChecks, sameAs: index }),
  minProperties: 1,
  maxProperties: 1,
};

/** An error message's matcher: `sameAs` names a recorded request, which has no message. */
const messageMatcherSchema: SchemaObject = {
  ...closedObject({ ...valueChecks, sameAs: forbidden }),
  minProperties: 1,
  maxProperties: 1,
};

/** Header matchers are keyed by lower-case name. */
const headerMatchersSchema: SchemaObject = {
  type: 'object',
  propertyNames: { pattern: '^[^A-Z]*$' },
  additionalProperties: valueMatcherSchema,
};

const expectedBodySchema: SchemaObject = {
  ...closedObject({ json: anyJson, text, empty: isTrue }),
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
  },
  ['method', 'path'],
);

const expectedGapSchema = closedObject(
  { from: index, to: index, kind: { enum: Object.values(GapKind) }, baseMs: milliseconds },
  ['from', 'to', 'kind', 'baseMs'],
);

const expectedErrorSchema = closedObject(
  {
    kind: { enum: Object.values(ErrorKind) },
    status: statusCode,
    requestID: text,
    errorClass: text,
    message: messageMatcherSchema,
  },
  ['kind'],
);

const expectedResponseSchema = closedObject({ status: statusCode, headers: headerMatchersSchema }, [
  'status',
]);

/** `runs` nests an outcome in an outcome, so the shape refers to itself through `$defs`. */
const scenarioOutcomeSchema = closedObject({
  result: anyJson,
  error: expectedErrorSchema,
  response: expectedResponseSchema,
  runs: { type: 'array', items: { $ref: '#/$defs/outcome' } },
});

const scenarioExpectationSchema = closedObject(
  {
    requests: { type: 'array', items: expectedRequestSchema },
    requestOrder: { enum: Object.values(RequestOrder) },
    gaps: { type: 'array', items: expectedGapSchema },
    outcomes: { type: 'array', items: { $ref: '#/$defs/outcome' } },
    origins: { type: 'array', items: text },
    logs: closedObject({
      present: { type: 'array', items: text },
      absent: { type: 'array', items: text },
    }),
  },
  ['requests', 'outcomes'],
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

const scenarioCallSchema: SchemaObject = {
  ...closedObject(
    {
      target: { type: 'string', minLength: 1 },
      args: jsonMap,
      requestOptions: jsonMap,
      mode: { enum: Object.values(CallMode) },
      abortAfterMs: milliseconds,
      concurrency: { type: 'integer', minimum: 2 },
      waitMs: milliseconds,
    },
    ['target', 'mode'],
  ),
  allOf: [
    requiredExactlyForMode(CallMode.abortAfterMs, 'abortAfterMs'),
    requiredExactlyForMode(CallMode.concurrent, 'concurrency'),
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
        captureLogs: { const: true },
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
