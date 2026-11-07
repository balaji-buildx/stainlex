import type { SchemaObject } from 'ajv';

import { ScriptedAction } from '../enums/scripted-action.enum.js';
import {
  anyJson,
  byteCount,
  closedObject,
  forbidden,
  isTrue,
  milliseconds,
  positiveCount,
  statusCode,
  text,
} from './scenario-primitives.schema.js';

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
 * @param lastStep - the side's own keys: `terminate` on the server, `waitMs` and
 *   `waitForReconnecting` on the client.
 * @returns the step schema.
 */
export function webSocketStepSchema(lastStep: Record<string, SchemaObject>): SchemaObject {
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

export const scriptedRouteSchema = closedObject(
  { method: text, path: text, responses: { type: 'array', items: scriptedResponseSchema } },
  ['method', 'path', 'responses'],
);
