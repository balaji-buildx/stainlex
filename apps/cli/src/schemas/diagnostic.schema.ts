import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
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
 * Closed, every key required, because the reporter always writes every key, `null` included.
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
  },
};
