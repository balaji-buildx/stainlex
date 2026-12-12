import type { SchemaObject } from 'ajv';

import { ExtractionSource } from '../enums/extraction-source.enum.js';
import { forbid } from './monitor-assertion.schema.js';

/** An `if` that holds when `from` is `source`. */
const fromIs = (source: ExtractionSource): SchemaObject => ({
  type: 'object',
  required: ['from'],
  properties: { from: { const: source } },
});

/**
 * The schema of one extraction (appendix A.3): `from` and `as` are required; `from: json` needs `path` and refuses
 * `name`, `from: header` needs `name` and refuses `path`, and `from: status` and `from: text` (the whole body) take
 * neither.
 */
export const monitorExtractionSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['from', 'as'],
  properties: {
    from: { enum: Object.values(ExtractionSource) },
    path: { type: 'string', minLength: 1 },
    name: { type: 'string', minLength: 1 },
    as: { type: 'string', minLength: 1 },
  },
  allOf: [
    {
      if: fromIs(ExtractionSource.json),
      then: { type: 'object', required: ['path'], ...forbid(['name']) },
    },
    {
      if: fromIs(ExtractionSource.header),
      then: { type: 'object', required: ['name'], ...forbid(['path']) },
    },
    { if: fromIs(ExtractionSource.status), then: forbid(['path', 'name']) },
    { if: fromIs(ExtractionSource.text), then: forbid(['path', 'name']) },
  ],
};
