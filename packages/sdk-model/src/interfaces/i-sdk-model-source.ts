import type { IConfigDocument, IResolvedEditions, IStainlessConfig } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

/**
 * Everything one SDK model is built from.
 *
 * @remarks
 * Both the loaded config document and the validated config are needed. The validated config gives
 * typed values. The document gives the keys' source order (`positions.keyPaths()`), their positions
 * for diagnostics, and the raw bytes for `configHash`. Order cannot come from the validated object,
 * because JavaScript moves integer-like keys to the front (P3).
 */
export interface ISdkModelSource {
  /** The loaded spec. */
  spec: ISpecDocument;
  /** The loaded config document that `config` was validated from. */
  configDocument: IConfigDocument;
  /** The validated config. */
  config: IStainlessConfig;
  /**
   * The resolved editions. M0 reads them only to report a switched-on behaviour the SDK model does
   * not model yet (per-endpoint security), never to change the model.
   */
  editions: IResolvedEditions;
}
