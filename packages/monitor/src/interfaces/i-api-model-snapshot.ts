import type { IJsonObject } from '@stainlex/config';
import type { IOpenApiDocument } from '@stainlex/openapi';
import type { ISdkModel } from '@stainlex/sdk-model';

/**
 * The SDK model and the part of the spec a monitor run reads, as plain JSON (F48, appendix B.2).
 *
 * @remarks
 * A bundled runner (Lambda, Workers) has no OpenAPI loader, so the bundle carries this instead of building the model.
 * The model holds no `Map` or `Set`, so it round-trips through `JSON.stringify` unchanged. Of the spec it keeps the
 * documents the run reads and drops `sourceFiles` and `positions`, which are not JSON and which the run does not read.
 */
export interface IApiModelSnapshot {
  /** The SDK model, whole. */
  model: ISdkModel;
  /** The spec's bundled data, where `call` steps find their operation and `matchesSchema` its response schema. */
  bundledDocument: IJsonObject;
  /**
   * The spec's typed document trimmed to what a run reads: the preflight falls back to its first `servers` entry for
   * the base URL. `paths` and `components` are left out, since `bundledDocument` already carries them.
   */
  document: Pick<IOpenApiDocument, 'openapi' | 'info' | 'servers'>;
  /** The spec's major.minor version, which picks the response schema dialect. */
  openapiVersion: '3.0' | '3.1';
}
