import type { IJsonObject } from '@stainlex/config';

/**
 * The response schema an operation declares for one status (F48, appendix A.6).
 */
export interface IResolvedResponseSchema {
  /** The JSON Pointer of the schema in the raw spec; the key the run's compiled-schema cache uses. */
  pointer: string;
  /** The schema with the spec's `components` attached at the root, so its `#/components/...` references resolve. */
  schema: IJsonObject;
}
