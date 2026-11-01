import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { JSONSchemaType } from 'ajv';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IJsonReport } from '../interfaces/i-json-report.js';

/** A 1-based line or column number. */
const position = { type: 'integer', minimum: 1 } as const;

/**
 * The `null` branch of a key that is a value or `null`. `nullable: true` is what Ajv's
 * `JSONSchemaType` requires of a `null` branch; with `type: 'null'` it changes nothing.
 */
const nullValue = { type: 'null', nullable: true } as const;

/**
 * The published schema of the `--format json` result (F42, acceptance 5), which
 * `stainlex schema --result` prints.
 *
 * @remarks
 * - Typed as `JSONSchemaType<IJsonReport>`, so the compiler refuses a schema that drifts from the
 *   document the reporter prints.
 * - Every object is closed (`additionalProperties: false`) and lists every key as required, because
 *   the reporter always writes every key, `null` included.
 * - A key that may be `null` is an `anyOf` of `null` and its value's schema, which any draft 7
 *   validator reads.
 * - `schemaVersion` is the constant `cliResultSchemaVersion`, so a consumer that validates against
 *   this schema refuses a result of another version.
 */
export const cliResultSchema: JSONSchemaType<IJsonReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex --format json result',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'isFailing',
    'diagnostics',
    'writtenTargets',
    'failedTargets',
    'error',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    isFailing: { type: 'boolean' },
    diagnostics: {
      type: 'array',
      items: {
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
                  nullValue,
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
                  nullValue,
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
          target: { anyOf: [nullValue, { type: 'string' }] },
          fix: { anyOf: [nullValue, { type: 'string' }] },
        },
      },
    },
    writtenTargets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['target', 'outputPath', 'fileCount'],
        properties: {
          target: { type: 'string' },
          outputPath: { type: 'string' },
          fileCount: { type: 'integer', minimum: 0 },
        },
      },
    },
    failedTargets: { type: 'array', items: { type: 'string' } },
    error: {
      anyOf: [
        nullValue,
        {
          type: 'object',
          additionalProperties: false,
          required: ['code', 'message', 'exitCode'],
          properties: {
            code: { type: 'string' },
            message: { type: 'string' },
            exitCode: { type: 'integer' },
          },
        },
      ],
    },
  },
};
