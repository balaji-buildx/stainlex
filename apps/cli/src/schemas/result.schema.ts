import type { SchemaObject } from 'ajv';

import { cliResultSchema } from './cli-result.schema.js';
import { conformanceResultSchema } from './conformance-result.schema.js';

/**
 * What `stainlex schema --result` prints: every `--format json` result a command prints, as one
 * schema (F42 acceptance 5, MB-14).
 *
 * @remarks
 * - An `anyOf` of the closed result schemas, so a consumer validates any result against the one
 *   published schema: the build and lint result (`cliResultSchema`) and the conformance result
 *   (`conformanceResultSchema`). The two are disjoint, since each is closed and requires keys the
 *   other lacks.
 * - Every member carries `schemaVersion` as the constant `cliResultSchemaVersion`, so the
 *   published schema has one version.
 * - Registering a new result document means adding its schema here (unconfirmed form: the plan
 *   says only that the conformance schema is "registered for `schema --result`").
 */
export const resultSchema: SchemaObject = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex --format json results',
  anyOf: [cliResultSchema, conformanceResultSchema],
};
