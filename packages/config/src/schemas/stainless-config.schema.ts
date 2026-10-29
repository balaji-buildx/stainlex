import type { JSONSchemaType } from 'ajv';

import type { IClientOptionConfig } from '../interfaces/i-client-option-config.js';
import type { IMethodConfig } from '../interfaces/i-method-config.js';
import type { IModelConfig } from '../interfaces/i-model-config.js';
import type { IReadmeConfig } from '../interfaces/i-readme-config.js';
import type { IResourceConfig } from '../interfaces/i-resource-config.js';
import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';

/**
 * One `client_settings.opts.<name>` entry. `type` is required, as the Stainless config reference
 * says; `auth.security_scheme` is required whenever `auth` is written.
 */
const clientOptionSchema: JSONSchemaType<IClientOptionConfig> = {
  type: 'object',
  additionalProperties: true,
  required: ['type'],
  properties: {
    type: { type: 'string', enum: ['boolean', 'number', 'string', 'integer'] },
    read_env: { type: 'string', nullable: true, not: { type: 'null' } },
    auth: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      additionalProperties: true,
      required: ['security_scheme'],
      properties: { security_scheme: { type: 'string' } },
    },
  },
};

/**
 * A method entry: the shorthand string, or the object form. `anyOf` rather than a type array,
 * because the shared Ajv instance runs in strict mode without `allowUnionTypes`.
 */
const methodEntrySchema: JSONSchemaType<string | IMethodConfig> = {
  anyOf: [
    { type: 'string' },
    {
      type: 'object',
      additionalProperties: true,
      required: [],
      properties: {
        type: { type: 'string', nullable: true, not: { type: 'null' } },
        endpoint: { type: 'string', nullable: true, not: { type: 'null' } },
      },
    },
  ],
};

/** A model entry: a schema reference string, or the object form. */
const modelEntrySchema: JSONSchemaType<string | IModelConfig> = {
  anyOf: [
    { type: 'string' },
    {
      type: 'object',
      additionalProperties: true,
      required: [],
      properties: {
        openapi_uri: { type: 'string', nullable: true, not: { type: 'null' } },
      },
    },
  ],
};

/** One `resources.<name>` entry. Sub-resources and the other keys are left to the report. */
const resourceSchema: JSONSchemaType<IResourceConfig> = {
  type: 'object',
  additionalProperties: true,
  required: [],
  properties: {
    models: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      required: [],
      additionalProperties: modelEntrySchema,
    },
    methods: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      required: [],
      additionalProperties: methodEntrySchema,
    },
  },
};

/** The `readme` section: only `example_requests.default` is typed; every other key is left to the report. */
const readmeSchema: JSONSchemaType<IReadmeConfig> = {
  type: 'object',
  additionalProperties: true,
  required: [],
  properties: {
    example_requests: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      additionalProperties: true,
      required: [],
      properties: {
        default: {
          type: 'object',
          nullable: true,
          not: { type: 'null' },
          additionalProperties: true,
          required: ['endpoint'],
          properties: {
            type: { type: 'string', enum: ['request'], nullable: true, not: { type: 'null' } },
            endpoint: { type: 'string' },
            params: {
              type: 'object',
              nullable: true,
              not: { type: 'null' },
              required: [],
              additionalProperties: true,
            },
          },
        },
      },
    },
  },
};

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
    environments: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      required: [],
      additionalProperties: { type: 'string' },
    },
    client_settings: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      additionalProperties: true,
      required: [],
      properties: {
        opts: {
          type: 'object',
          nullable: true,
          not: { type: 'null' },
          required: [],
          additionalProperties: clientOptionSchema,
        },
      },
    },
    readme: { ...readmeSchema, nullable: true, not: { type: 'null' } },
    resources: {
      type: 'object',
      nullable: true,
      not: { type: 'null' },
      required: [],
      additionalProperties: resourceSchema,
    },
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
