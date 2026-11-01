import type { JSONSchemaType } from 'ajv';

import type { IWorkspaceStatusReport } from '../interfaces/i-workspace-status-report.js';

/**
 * The `null` branch of a key that is a value or `null`, as in the result schema.
 */
const nullValue = { type: 'null', nullable: true } as const;

/**
 * The schema of the `workspace status --format json` document.
 *
 * @remarks
 * Typed as `JSONSchemaType<IWorkspaceStatusReport>`, so the compiler refuses a schema that drifts
 * from what the reporter prints. Closed, with every key required, because the reporter writes every
 * key. Not printed by any command yet, so it carries no version of its own (UNCONFIRMED, D38).
 */
export const workspaceStatusSchema: JSONSchemaType<IWorkspaceStatusReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex workspace status --format json',
  type: 'object',
  additionalProperties: false,
  required: ['workspaceFile', 'config', 'specs', 'targets', 'generatorVersion'],
  properties: {
    workspaceFile: { anyOf: [nullValue, { type: 'string' }] },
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
    generatorVersion: { anyOf: [nullValue, { type: 'string' }] },
  },
};
