import type { SchemaObject } from 'ajv';

import { flag, group, mapOf, text, textList } from '../constants/schema-fragments.constant.js';
import {
  clientSettingsSchema,
  environmentsSchema,
  multipartSettingsSchema,
  paginationSchema,
  querySettingsSchema,
  securitySchema,
  securitySchemesSchema,
  streamingSchema,
} from './client-runtime-config.schema.js';
import { diagnosticsSchema } from './diagnostics-config.schema.js';
import {
  openapiSchema,
  readmeSchema,
  settingsSchema,
} from './readme-openapi-settings-config.schema.js';
import { resourceSchema, resourcesSchema } from './resources-config.schema.js';
import { targetsSchema } from './targets-config.schema.js';

const casingProperties: SchemaObject = {
  snake: text('The snake_case rendering.'),
  pascal: text('The PascalCase rendering.'),
  capital: text('The spaced Capital Words rendering.'),
  camel: text('The camelCase rendering.'),
};
const casingSchema: SchemaObject = group('How a term renders in each casing.', casingProperties);

const organizationSchema: SchemaObject = group(
  'Organisation metadata rendered into the README and SECURITY.md.',
  {
    name: text('The lowercase organisation name; the client name defaults to it.'),
    docs: text('A link to the API documentation, shown in the README.'),
    contact: text('A support email, shown in the README.'),
    security_contact: text('The email for reporting vulnerabilities, written into SECURITY.md.'),
    security_policy_url: text('A link to the security policy, written into SECURITY.md.'),
    security_policy_terms: text('Extra policy terms, written as a section of SECURITY.md.'),
    github_org: text('The GitHub organisation the production SDKs live in.'),
    upload_spec: flag('Publishes the input spec with the SDK so CI can run mock-server tests.'),
  },
  ['name'],
);

const codeflowSchema: SchemaObject = group('Release automation in GitHub.', {
  release_environment: text('The GitHub environment the release workflow runs in.'),
  publish_packages: flag('Whether the automation also publishes to package registries.'),
  reviewers: textList('The default reviewers of the release pull request.'),
  code_owners: mapOf(textList('The owners of the files.'), 'CODEOWNERS entries, by glob.'),
  detect_breaking_changes: flag('Reports likely breaking changes against the previous release.'),
});

/**
 * The published JSON Schema of `stainless.yml`: every key the config reference documents, typed and
 * described (F2, ruling R3).
 *
 * @remarks
 * - **Tighten, never close.** Every documented key has a type, an enum or an item shape, and a
 *   description. Every object keeps `additionalProperties: true`, so whether a key is documented
 *   stays the key-ownership registry's decision and an unknown key is one `Config/UndocumentedKey`
 *   warning, never a `Config/SchemaViolation`.
 * - **A type guard, not a derivation.** The schema is plain JSON Schema, checked against
 *   `IStainlessConfig` through `ajv.compile<IStainlessConfig>()`. `JSONSchemaType` cannot express
 *   the unions the reference documents, and `IStainlessConfig` types only the keys a task honours,
 *   so the two are aligned by hand, as the OpenAPI subset's schema is.
 * - Each section lives in the schema file named for its config-reference page. `$defs.resource` is
 *   the one recursive shape, because a sub-resource has the shape of a resource.
 * - `environments`, `resources` and `readme` are required by the Stainless schema but not by this
 *   one: an absent section is filled from `defaultSections` and reported as `Config/DefaultApplied`.
 */
export const stainlessConfigSchema: SchemaObject = {
  type: 'object',
  additionalProperties: true,
  required: ['organization'],
  $defs: { resource: resourceSchema },
  properties: {
    organization: organizationSchema,
    edition: text('The top-level edition, a dated opt-in to breaking changes in interpretation.'),
    prefer_title_over_refnames: flag('false names union variants by ref name rather than title.'),
    environments: environmentsSchema,
    client_settings: clientSettingsSchema,
    readme: readmeSchema,
    resources: resourcesSchema,
    settings: settingsSchema,
    targets: targetsSchema,
    query_settings: querySettingsSchema,
    multipart_settings: multipartSettingsSchema,
    security: securitySchema,
    security_schemes: securitySchemesSchema,
    pagination: paginationSchema,
    unspecified_endpoints: textList(
      'Endpoints, as "verb /path", that every SDK deliberately omits.',
    ),
    codeflow: codeflowSchema,
    custom_casings: mapOf(
      {
        description: 'The casing of one term, as an object or as a plain string.',
        anyOf: [
          group(
            'The casing of one term: an initialism flag, casings, or singular and plural casings.',
            {
              initialism: flag(
                'true treats the term as an abbreviation; false removes a built-in one.',
              ),
              ...casingProperties,
              singular: { ...casingSchema, description: 'The casings of the singular form.' },
              plural: { ...casingSchema, description: 'The casings of the plural form.' },
            },
          ),
          text(
            'A plain string: the one casing the term renders as. UNCONFIRMED (D38): seen in ' +
              'stainlu/stainful tests/fixtures/custom_casings, not in the reference.',
          ),
        ],
      },
      'Per-term casing and initialism overrides.',
    ),
    openapi: openapiSchema,
    streaming: streamingSchema,
    constants: group('Constants exported from the root package (Python and TypeScript).', {
      package: {
        type: 'object',
        additionalProperties: { type: ['string', 'number', 'boolean'] },
        description: 'Values exported from the SDK root package: strings, numbers or booleans.',
      },
    }),
    diagnostics: diagnosticsSchema,
  },
};
