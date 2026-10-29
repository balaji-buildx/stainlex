import type { JSONSchemaType } from 'ajv';

import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';

/**
 * The JSON Schema for the M0 subset of `stainless.yml`, bound to `IStainlessConfig` so the two
 * cannot drift.
 *
 * @remarks
 * `additionalProperties: true` at every level (ruling R3). The schema only checks the keys it
 * models; an unmodelled key is never a schema error, because a real customer file must validate
 * (F2 acceptance 1) and whether a key is documented is the key-ownership registry's call. Optional
 * keys carry `nullable: true` because Ajv's `JSONSchemaType` requires it of optional properties.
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
        docs: { type: 'string', nullable: true },
        contact: { type: 'string', nullable: true },
      },
    },
    targets: {
      type: 'object',
      nullable: true,
      additionalProperties: true,
      required: [],
      properties: {
        typescript: {
          type: 'object',
          nullable: true,
          additionalProperties: true,
          required: ['package_name'],
          properties: { package_name: { type: 'string' } },
        },
      },
    },
  },
};
