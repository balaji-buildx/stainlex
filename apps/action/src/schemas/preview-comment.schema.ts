import {
  diagnosticSchema,
  diffResultSchema,
  nullableStringSchema,
  nullValueSchema,
} from '@stainlex/core';
import type { JSONSchemaType } from 'ajv';

import { previewCommentSchemaVersion } from '../constants/preview-comment.constant.js';
import { PreviewArtefactKind } from '../enums/preview-artefact-kind.enum.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';

/** One target's packaged preview. */
const artefactSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'files', 'branch', 'commit'],
  properties: {
    kind: { type: 'string', enum: Object.values(PreviewArtefactKind) },
    files: { type: 'array', items: { type: 'string' } },
    branch: nullableStringSchema,
    commit: nullableStringSchema,
  },
} as const;

/**
 * The schema of `preview-comment.json` (F40, M6 task 587).
 *
 * @remarks
 * - Typed as `JSONSchemaType<IPreviewComment>`, so the compiler refuses a schema that drifts from the
 *   document the preview mode writes.
 * - Closed, with every key required, because the fork-safe job (589) posts only a document that
 *   validates: an extra key from a forked build is refused, not rendered.
 * - `breaking` is `diffResultSchema` itself, the one schema of F41's result.
 */
export const previewCommentSchema: JSONSchemaType<IPreviewComment> = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'stainlex preview comment',
  type: 'object',
  additionalProperties: false,
  required: [
    'schemaVersion',
    'base',
    'headRef',
    'diagnostics',
    'breaking',
    'commitMessage',
    'targets',
  ],
  properties: {
    schemaVersion: { type: 'integer', const: previewCommentSchemaVersion },
    base: { type: 'string' },
    headRef: { type: 'string' },
    diagnostics: {
      type: 'object',
      additionalProperties: false,
      required: ['introduced', 'fixed'],
      properties: {
        introduced: { type: 'array', items: diagnosticSchema },
        fixed: { type: 'array', items: diagnosticSchema },
      },
    },
    breaking: diffResultSchema,
    commitMessage: nullableStringSchema,
    targets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['target', 'commitMessage', 'artefact'],
        properties: {
          target: { type: 'string' },
          commitMessage: nullableStringSchema,
          artefact: { anyOf: [nullValueSchema, artefactSchema] },
        },
      },
    },
  },
};
