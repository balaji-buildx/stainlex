import type { SchemaObject } from 'ajv';

import { ErrorKind } from '../enums/error-kind.enum.js';

const text: SchemaObject = { type: 'string' };
const texts: SchemaObject = { type: 'array', items: text };
const statusCode: SchemaObject = { type: 'integer', minimum: 100, maximum: 599 };
/**
 * A response header name holds no upper-case letter, as the scenario schema requires of matcher keys,
 * so a case-preserving driver is refused instead of letting `absent` pass on a miscased key.
 */
const lowerCaseName: SchemaObject = { pattern: '^[^A-Z]*$' };

const driverErrorSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'className', 'message', 'status', 'requestID', 'errorClass'],
  properties: {
    kind: { enum: Object.values(ErrorKind) },
    className: text,
    message: text,
    status: { ...statusCode, nullable: true },
    requestID: { ...text, nullable: true },
    errorClass: { ...text, nullable: true },
  },
};

const driverResponseSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'headers'],
  properties: {
    status: statusCode,
    headers: { type: 'object', propertyNames: lowerCaseName, additionalProperties: text },
  },
};

/**
 * `runs` nests an outcome in an outcome, so the shape refers to itself through `$defs`. `missing` is
 * `true` or absent: a driver reports a target its name map lacks that way (M2b task 66).
 */
const driverCallOutcomeSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  properties: {
    result: {},
    error: driverErrorSchema,
    response: driverResponseSchema,
    runs: { type: 'array', items: { $ref: '#/$defs/outcome' } },
    missing: { const: true },
  },
};

/**
 * The JSON Schema of the report file a conformance driver writes (`IDriverReport`).
 *
 * @remarks
 * - **Closed.** Every object has `additionalProperties: false`, so a driver that drifts from the
 *   report shape fails validation instead of being half-read.
 * - **A type guard, not a derivation.** It is compiled with `ajv.compile<IDriverReport>()`, because
 *   `JSONSchemaType` cannot express the free-form `JsonValue` result or the recursive `runs`, so it is
 *   aligned with `IDriverReport` by hand, as the scenario schema is.
 * - `status`, `requestID` and `errorClass` are required and `nullable`, because the driver always
 *   reports them, with `null` for an error that carries none.
 */
export const driverReportSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['outcomes', 'requestedOrigins', 'refusedOrigins', 'faults', 'logs'],
  properties: {
    outcomes: { type: 'array', items: { $ref: '#/$defs/outcome' } },
    requestedOrigins: texts,
    refusedOrigins: texts,
    faults: texts,
    logs: texts,
  },
  $defs: { outcome: driverCallOutcomeSchema },
};
