import type { IConfigDocument, IResolvedEditions, IStainlessConfig } from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

import type { IExtensionScanTargets } from './i-extension-scan-targets.js';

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
  /** The editions the config resolves to, which switch SDK-model behaviours on (F3). */
  editions: IResolvedEditions;
  /** The enabled and generated targets that set the severity of an unhonoured spec extension. */
  extensionScanTargets: IExtensionScanTargets;
  /**
   * The type names the generated targets' writers name unqualified in members, sorted and without
   * repeats (D46). A nested type is never given one of them.
   */
  reservedTypeNames: readonly string[];
}
