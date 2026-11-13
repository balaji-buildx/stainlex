import { ContractRow, ScenarioOutcomeKind } from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IConformanceJsonReport } from '../interfaces/i-conformance-json-report.js';
import { nullValueSchema } from './diagnostic.schema.js';

/**
 * The schema of the `stainlex conformance --format json` document (F42, MB-14).
 *
 * @remarks
 * - Typed as `JSONSchemaType<IConformanceJsonReport>`, so the compiler refuses a schema that drifts
 *   from what the reporter prints.
 * - Closed, with every key required, because the reporter writes every key, `null` included.
 * - `schemaVersion` is the constant `cliResultSchemaVersion`: the conformance document is one of
 *   the results `stainlex schema --result` publishes (`resultSchema`).
 */
export const conformanceResultSchema: JSONSchemaType<IConformanceJsonReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex conformance --format json result',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'target',
    'runtime',
    'results',
    'uncoveredRows',
    'exceptedRows',
    'isFailing',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    target: { type: 'string' },
    runtime: { anyOf: [nullValueSchema, { type: 'string' }] },
    results: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'fixture', 'row', 'outcome', 'failures'],
        properties: {
          id: { type: 'string' },
          fixture: { type: 'string' },
          row: { type: 'string', enum: Object.values(ContractRow) },
          outcome: { type: 'string', enum: Object.values(ScenarioOutcomeKind) },
          failures: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    uncoveredRows: {
      type: 'array',
      items: { type: 'string', enum: Object.values(ContractRow) },
    },
    exceptedRows: {
      type: 'array',
      items: { type: 'string', enum: Object.values(ContractRow) },
    },
    isFailing: { type: 'boolean' },
  },
};
