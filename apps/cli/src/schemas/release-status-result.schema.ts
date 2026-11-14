import { MaturityRung } from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IReleaseStatusJsonReport } from '../interfaces/i-release-status-json-report.js';
import { diagnosticSchema, nullValueSchema } from './diagnostic.schema.js';

/**
 * The published schema of the `release status` `--format json` result (F38, F42), one of the results
 * `stainlex schema --result` prints (`resultSchema`).
 *
 * @remarks
 * Typed as `JSONSchemaType<IReleaseStatusJsonReport>`, so the compiler refuses a schema that drifts
 * from the document the reporter prints. Closed, with every key required, `null` included. It
 * requires `currentVersion`, `nextVersion` and `maturity`, which no other result has, so it stays
 * disjoint from them. A new document, not a changed one, so `cliResultSchemaVersion` is unchanged.
 */
export const releaseStatusResultSchema: JSONSchemaType<IReleaseStatusJsonReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex release status --format json result',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'isFailing',
    'currentVersion',
    'nextVersion',
    'changelogPreview',
    'maturity',
    'diagnostics',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    isFailing: { type: 'boolean' },
    currentVersion: { anyOf: [nullValueSchema, { type: 'string' }] },
    nextVersion: { anyOf: [nullValueSchema, { type: 'string' }] },
    changelogPreview: { anyOf: [nullValueSchema, { type: 'string' }] },
    maturity: {
      type: 'object',
      additionalProperties: false,
      required: ['rung', 'errorCount', 'warningCount', 'noteCount'],
      properties: {
        rung: { type: 'string', enum: Object.values(MaturityRung) },
        errorCount: { type: 'integer', minimum: 0 },
        warningCount: { type: 'integer', minimum: 0 },
        noteCount: { type: 'integer', minimum: 0 },
      },
    },
    diagnostics: { type: 'array', items: diagnosticSchema },
  },
};
