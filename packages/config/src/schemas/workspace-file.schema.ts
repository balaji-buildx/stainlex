import type { JSONSchemaType } from 'ajv';

import type { IWorkspaceFile } from '../interfaces/i-workspace-file.js';

/**
 * The JSON Schema for a workspace file, bound to `IWorkspaceFile`.
 *
 * @remarks
 * Other keys are allowed, because Stainless may add some and stainlex reads only the S14
 * documented keys and `generator_version`. Every optional key forbids `null` as well as declaring `nullable: true`, which
 * `JSONSchemaType` requires: a `null` path would otherwise reach `path.resolve` as a crash.
 */
export const workspaceFileSchema: JSONSchemaType<IWorkspaceFile> = {
  type: 'object',
  additionalProperties: true,
  required: [],
  properties: {
    project: { type: 'string', nullable: true, not: { type: 'null' } },
    openapi_spec: { type: 'string', nullable: true, not: { type: 'null' } },
    stainless_config: { type: 'string', nullable: true, not: { type: 'null' } },
    generator_version: { type: 'string', nullable: true, not: { type: 'null' } },
    targets: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      required: [],
      additionalProperties: {
        type: 'object',
        additionalProperties: true,
        required: [],
        properties: {
          output_path: { type: 'string', nullable: true, not: { type: 'null' } },
        },
      },
    },
  },
};
