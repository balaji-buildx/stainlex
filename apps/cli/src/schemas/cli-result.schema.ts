import type { JSONSchemaType } from 'ajv';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IJsonReport } from '../interfaces/i-json-report.js';
import { diagnosticSchema, nullValueSchema } from './diagnostic.schema.js';

/**
 * The published schema of the `build` and `lint` `--format json` result (F42, acceptance 5), one of
 * the results `stainlex schema --result` prints (`resultSchema`).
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
      items: diagnosticSchema,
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
        nullValueSchema,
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
