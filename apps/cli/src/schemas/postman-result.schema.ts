import { cliResultSchemaVersion, diagnosticSchema } from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import type { IPostmanGenerateJsonReport } from '../interfaces/i-postman-generate-json-report.js';

/**
 * The published schema of the `postman generate` `--format json` result (F49), one of the results
 * `stainlex schema --result` prints (`resultSchema`).
 *
 * @remarks
 * Typed as `JSONSchemaType<IPostmanGenerateJsonReport>`, so the compiler refuses a schema that drifts from the document
 * the reporter prints. Closed, with every key required. It requires `requestCount`, which no other result has, so it
 * stays disjoint from them. A new document, not a changed one, so `cliResultSchemaVersion` is unchanged.
 */
export const postmanResultSchema: JSONSchemaType<IPostmanGenerateJsonReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex postman generate --format json result',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'isFailing',
    'files',
    'requestCount',
    'folderCount',
    'endpointsNotInSdk',
    'diagnostics',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    isFailing: { type: 'boolean' },
    files: { type: 'array', items: { type: 'string' } },
    requestCount: { type: 'integer', minimum: 0 },
    folderCount: { type: 'integer', minimum: 0 },
    endpointsNotInSdk: { type: 'integer', minimum: 0 },
    diagnostics: { type: 'array', items: diagnosticSchema },
  },
};
