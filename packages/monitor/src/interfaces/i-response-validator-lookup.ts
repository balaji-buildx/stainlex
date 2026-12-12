import type { JsonValue } from '@stainlex/config';

import type { IDocumentValidator } from './i-document-validator.js';

/**
 * The validator a source gives for one response schema (F48, M16 appendix §A.1).
 */
export interface IResponseValidatorLookup {
  /** The response schema's validator; `null` when there is none, which makes `matchesSchema` skip, never pass. */
  validator: IDocumentValidator<JsonValue> | null;
  /** Why there is no validator, such as Ajv's compile error; `null` when there is one. */
  reason: string | null;
}
