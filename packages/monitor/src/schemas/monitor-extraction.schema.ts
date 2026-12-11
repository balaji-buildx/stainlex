import type { SchemaObject } from 'ajv';

import { ExtractionSource } from '../enums/extraction-source.enum.js';

/**
 * The schema of one extraction (appendix A.3): `from` and `as` are required.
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
};
