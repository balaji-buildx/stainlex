import type { JSONSchemaType } from 'ajv';

import type { IWorkspaceFile } from '../interfaces/i-workspace-file.js';

/**
 * The JSON Schema for a workspace file, bound to `IWorkspaceFile`.
 *
 * @remarks
 * Other keys are allowed, because Stainless may add some and stainlex reads only the four S14
 * documents.
 */
export const workspaceFileSchema: JSONSchemaType<IWorkspaceFile> = {
  type: 'object',
  additionalProperties: true,
  required: [],
  properties: {
    project: { type: 'string', nullable: true },
    openapi_spec: { type: 'string', nullable: true },
    stainless_config: { type: 'string', nullable: true },
    targets: {
      type: 'object',
      nullable: true,
      required: [],
      additionalProperties: {
        type: 'object',
        additionalProperties: true,
        required: [],
        properties: { output_path: { type: 'string', nullable: true } },
      },
    },
  },
};
