import type { SchemaObject } from 'ajv';

/*
 * The building blocks the scenario schema and its parts share: the scalar schemas, the forbidden
 * key, and the closed object every fixed-shape object in a scenario is.
 */

export const text: SchemaObject = { type: 'string' };
export const anyJson: SchemaObject = {};
export const index: SchemaObject = { type: 'integer', minimum: 0 };
export const milliseconds: SchemaObject = { type: 'integer', minimum: 0 };
export const byteCount: SchemaObject = { type: 'integer', minimum: 0 };
export const positiveCount: SchemaObject = { type: 'integer', minimum: 1 };
export const statusCode: SchemaObject = { type: 'integer', minimum: 100, maximum: 599 };
export const isTrue: SchemaObject = { const: true };
export const jsonMap: SchemaObject = { type: 'object', additionalProperties: anyJson };

/** A key that a branch forbids: its error is located at the key itself. */
export const forbidden = false;

/**
 * Builds a closed object schema: every key named, nothing else allowed.
 *
 * @param properties - the schema of each key.
 * @param required - the keys that must be present.
 * @returns the object schema.
 */
export function closedObject(
  properties: Record<string, SchemaObject | boolean>,
  required: string[] = [],
): SchemaObject {
  return { type: 'object', additionalProperties: false, required, properties };
}
