import { cliResultSchemaVersion, diagnosticSchema, diffResultSchema } from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import type { IPreviewJsonReport } from '../interfaces/i-preview-json-report.js';

/** The diff document nested in the preview document, without its root-only `$schema` and `title`. */
const { $schema: _rootOnlySchema, title: _documentTitle, ...breakingSchema } = diffResultSchema;

/**
 * The published schema of the `preview` `--format json` result (F40, F42), one of the results
 * `stainlex schema --result` prints (`resultSchema`).
 *
 * @remarks
 * Typed as `JSONSchemaType<IPreviewJsonReport>`, so the compiler refuses a schema that drifts from
 * the document the reporter prints. Closed, with every key required. It requires `breaking`, which
 * no other result has, so it stays disjoint from them. A new document, not a changed one, so
 * `cliResultSchemaVersion` is unchanged.
 */
export const previewResultSchema: JSONSchemaType<IPreviewJsonReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex preview --format json result',
  type: 'object',
  additionalProperties: false,
  required: ['schemaVersion', 'isFailing', 'base', 'diagnostics', 'breaking'],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    isFailing: { type: 'boolean' },
    base: { type: 'string' },
    diagnostics: {
      type: 'object',
      additionalProperties: false,
      required: ['introduced', 'fixed'],
      properties: {
        introduced: { type: 'array', items: diagnosticSchema },
        fixed: { type: 'array', items: diagnosticSchema },
      },
    },
    breaking: breakingSchema,
  },
};
