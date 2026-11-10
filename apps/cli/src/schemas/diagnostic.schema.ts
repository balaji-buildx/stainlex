import { DiagnosticSeverity, FixOperationKind, type IDiagnostic } from '@stainlex/diagnostics';
import type { JSONSchemaType } from 'ajv';

/** A 1-based line or column number. */
const position = { type: 'integer', minimum: 1 } as const;

/**
 * The `null` branch of a key that is a value or `null`. `nullable: true` is what Ajv's
 * `JSONSchemaType` requires of a `null` branch; with `type: 'null'` it changes nothing.
 */
export const nullValueSchema = { type: 'null', nullable: true } as const;

/**
 * One diagnostic in F4's JSON shape, as every `--format json` document that carries diagnostics
 * prints it: the run result and the `workspace status` document.
 *
 * @remarks
 * - Closed, every key required, because the reporter always writes every key, `null` included.
 * - Except `patch` (F4, added within schema v1): the reporter always writes it, but it is optional
 *   here so a v1 result printed before it existed still validates. An operation's `value` is the
 *   empty mapping a `set` writes, or `null` for a `remove`.
 */
export const diagnosticSchema: JSONSchemaType<IDiagnostic> = {
  type: 'object',
  additionalProperties: false,
  required: ['code', 'severity', 'message', 'location', 'target', 'fix'],
  properties: {
    code: { type: 'string' },
    severity: { type: 'string', enum: Object.values(DiagnosticSeverity) },
    message: { type: 'string' },
    location: {
      type: 'object',
      additionalProperties: false,
      required: ['spec', 'config'],
      properties: {
        spec: {
          anyOf: [
            nullValueSchema,
            {
              type: 'object',
              additionalProperties: false,
              required: ['file', 'line', 'column', 'jsonPointer'],
              properties: {
                file: { type: 'string' },
                line: position,
                column: position,
                jsonPointer: { type: 'string' },
              },
            },
          ],
        },
        config: {
          anyOf: [
            nullValueSchema,
            {
              type: 'object',
              additionalProperties: false,
              required: ['file', 'line', 'column', 'keyPath'],
              properties: {
                file: { type: 'string' },
                line: position,
                column: position,
                keyPath: { type: 'string' },
              },
            },
          ],
        },
      },
    },
    target: { anyOf: [nullValueSchema, { type: 'string' }] },
    fix: { anyOf: [nullValueSchema, { type: 'string' }] },
    patch: {
      type: 'object',
      nullable: true,
      additionalProperties: false,
      required: ['operations'],
      properties: {
        operations: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['kind', 'keyPath', 'value'],
            properties: {
              kind: { type: 'string', enum: Object.values(FixOperationKind) },
              keyPath: { type: 'string' },
              value: {
                anyOf: [
                  nullValueSchema,
                  { type: 'object', additionalProperties: false, required: [] },
                ],
              },
            },
          },
        },
      },
    },
  },
};
