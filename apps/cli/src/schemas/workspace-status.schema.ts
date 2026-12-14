import { cliResultSchemaVersion, diagnosticSchema, nullValueSchema } from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import type { IWorkspaceStatusReport } from '../interfaces/i-workspace-status-report.js';

/**
 * The published schema of the `workspace status --format json` document, which `workspace init --format json` prints
 * too, one of the results `stainlex schema --result` prints (`resultSchema`).
 *
 * @remarks
 * Typed as `JSONSchemaType<IWorkspaceStatusReport>`, so the compiler refuses a schema that drifts
 * from what the reporter prints. Closed, with every key required, because the reporter writes every
 * key. It requires `workspaceFile`, `config` and `generatorVersion`, which no other result has, so it stays disjoint
 * from them. A newly published document, not a changed one, so `cliResultSchemaVersion` is unchanged; it carries
 * that version as every published result does.
 */
export const workspaceStatusSchema: JSONSchemaType<IWorkspaceStatusReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex workspace status --format json',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'workspaceFile',
    'config',
    'specs',
    'targets',
    'generatorVersion',
    'diagnostics',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    workspaceFile: { anyOf: [nullValueSchema, { type: 'string' }] },
    config: { type: 'string' },
    specs: { type: 'array', items: { type: 'string' } },
    targets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['target', 'outputPath'],
        properties: { target: { type: 'string' }, outputPath: { type: 'string' } },
      },
    },
    generatorVersion: { anyOf: [nullValueSchema, { type: 'string' }] },
    diagnostics: { type: 'array', items: diagnosticSchema },
  },
};
