import type { JSONSchemaType } from 'ajv';

import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';

/**
 * The JSON Schema for the M0 subset of `stainless.yml`, bound to `IStainlessConfig` so the two
 * cannot drift.
 *
 * @remarks
 * - `additionalProperties: true` at every level (ruling R3). The schema only checks the keys it
 *   models; an unmodelled key is never a schema error, because a real customer file must validate
 *   (F2 acceptance 1) and whether a key is documented is the key-ownership registry's call.
 * - Every optional key carries `nullable: true`, because `JSONSchemaType` requires it, and
 *   `not: { type: 'null' }`, because the interfaces do not admit `null`. An empty YAML value is a
 *   finding, not a silently absent key.
 * - `package_name` is required only of an enabled target, so a target with `skip: true` needs none
 *   (D21).
 */
export const stainlessConfigSchema: JSONSchemaType<IStainlessConfig> = {
  type: 'object',
  additionalProperties: true,
  required: ['organization'],
  properties: {
    organization: {
      type: 'object',
      additionalProperties: true,
      required: ['name'],
      properties: {
        name: { type: 'string' },
        docs: { type: 'string', nullable: true, not: { type: 'null' } },
        contact: { type: 'string', nullable: true, not: { type: 'null' } },
      },
    },
    edition: { type: 'string', nullable: true, not: { type: 'null' } },
    prefer_title_over_refnames: { type: 'boolean', nullable: true, not: { type: 'null' } },
    settings: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      additionalProperties: true,
      required: [],
      properties: {
        per_endpoint_security: { type: 'boolean', nullable: true, not: { type: 'null' } },
        normalizer: { type: 'string', enum: ['v1'], nullable: true, not: { type: 'null' } },
      },
    },
    targets: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      additionalProperties: true,
      required: [],
      properties: {
        typescript: {
          type: 'object',
          nullable: true,
          not: { type: 'null' },
          additionalProperties: true,
          required: [],
          properties: {
            package_name: { type: 'string', nullable: true, not: { type: 'null' } },
            skip: { type: 'boolean', nullable: true, not: { type: 'null' } },
            edition: { type: 'string', nullable: true, not: { type: 'null' } },
            options: {
              type: 'object',
              nullable: true,
              not: { type: 'null' },
              additionalProperties: true,
              required: [],
              properties: {
                package_manager: {
                  type: 'string',
                  enum: ['pnpm', 'yarn', 'npm'],
                  nullable: true,
                  not: { type: 'null' },
                },
              },
            },
          },
          if: { properties: { skip: { const: true } }, required: ['skip'] },
          else: { required: ['package_name'] },
        },
        python: {
          type: 'object',
          nullable: true,
          not: { type: 'null' },
          additionalProperties: true,
          required: [],
          properties: {
            edition: { type: 'string', nullable: true, not: { type: 'null' } },
          },
        },
      },
    },
  },
};
