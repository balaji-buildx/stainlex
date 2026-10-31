import type { ITransformConfig } from './i-transform-config.js';

/**
 * The `openapi` section of `stainless.yml`, as far as the transform stage reads it (F5).
 *
 * @remarks
 * The schema types the code-sample keys too; this interface lists only what stainlex reads. The
 * deprecated `transformations` spelling is not listed: validation copies it under `transforms`
 * when `transforms` is unset, so a reader sees one list whichever spelling the file used.
 */
export interface IOpenApiConfig {
  /** The transforms, run in declared order before the spec is validated. */
  readonly transforms?: readonly ITransformConfig[];
}
