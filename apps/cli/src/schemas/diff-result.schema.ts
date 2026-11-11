import { CompatibilityVerdict, SurfaceChangeKind } from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IDiffJsonReport } from '../interfaces/i-diff-json-report.js';
import { diagnosticSchema, nullValueSchema } from './diagnostic.schema.js';

/** A string or `null`: how a draft-07 validator reads a key that may be `null`. */
const nullableStringSchema = { anyOf: [nullValueSchema, { type: 'string' }] } as const;

/** A number or `null`. */
const nullableNumberSchema = { anyOf: [nullValueSchema, { type: 'number' }] } as const;

/** One method an SDK-model diff names. */
const methodEntryProperties = {
  methodKey: { type: 'string' },
  configKeyPath: nullableStringSchema,
} as const;

/**
 * The schema of the `stainlex diff --format json` document (F41, F42).
 *
 * @remarks
 * - Typed as `JSONSchemaType<IDiffJsonReport>`, so the compiler refuses a schema that drifts from
 *   what the reporter prints.
 * - Closed, with every key required, because the reporter writes every key, `null` included.
 * - `schemaVersion` is the constant `cliResultSchemaVersion`: the diff document is one of the
 *   results `stainlex schema --result` publishes (`resultSchema`). It is a new document, not a
 *   change to an existing one, so the version is not bumped.
 */
export const diffResultSchema: JSONSchemaType<IDiffJsonReport> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex diff --format json result',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'isFailing',
    'base',
    'head',
    'targets',
    'modelDiff',
    'baselines',
    'diagnostics',
    'acknowledged',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: cliResultSchemaVersion },
    isFailing: { type: 'boolean' },
    base: { type: 'string' },
    head: nullableStringSchema,
    targets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['target', 'changes'],
        properties: {
          target: { type: 'string' },
          changes: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['kind', 'path', 'renamedFrom', 'verdict'],
              properties: {
                kind: { type: 'string', enum: Object.values(SurfaceChangeKind) },
                path: { type: 'string' },
                renamedFrom: nullableStringSchema,
                verdict: { type: 'string', enum: Object.values(CompatibilityVerdict) },
              },
            },
          },
        },
      },
    },
    modelDiff: {
      type: 'object',
      additionalProperties: false,
      required: ['addedMethods', 'removedMethods', 'changedMethods', 'changedDefaults'],
      properties: {
        addedMethods: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['methodKey', 'configKeyPath'],
            properties: methodEntryProperties,
          },
        },
        removedMethods: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['methodKey', 'configKeyPath'],
            properties: methodEntryProperties,
          },
        },
        changedMethods: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['methodKey', 'configKeyPath', 'changedFields'],
            properties: {
              ...methodEntryProperties,
              changedFields: { type: 'array', items: { type: 'string' } },
            },
          },
        },
        changedDefaults: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['subject', 'field', 'baseValue', 'headValue', 'configKeyPath'],
            properties: {
              subject: { type: 'string' },
              field: { type: 'string' },
              baseValue: nullableNumberSchema,
              headValue: nullableNumberSchema,
              configKeyPath: nullableStringSchema,
            },
          },
        },
      },
    },
    baselines: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['target', 'baselineRevision', 'checkedFiles'],
        properties: {
          target: { type: 'string' },
          baselineRevision: nullableStringSchema,
          checkedFiles: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    diagnostics: { type: 'array', items: diagnosticSchema },
    acknowledged: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['diagnostic', 'reason'],
        properties: {
          diagnostic: diagnosticSchema,
          reason: nullableStringSchema,
        },
      },
    },
  },
};
