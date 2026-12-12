import type { IJsonObject } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

/**
 * The response schema an operation declares for one status (F48, appendix A.6).
 */
export interface IResolvedResponseSchema {
  /** The JSON Pointer of the schema in the raw spec; the key the run's validator lookup cache uses. */
  pointer: string;
  /** The schema with the spec's `components` attached at the root, so its `#/components/...` references resolve. */
  schema: IJsonObject;
  /** The spec's OpenAPI version, which picks the Ajv build the schema compiles with (2020-12 for 3.1). */
  openapiVersion: ISpecDocument['openapiVersion'];
}
