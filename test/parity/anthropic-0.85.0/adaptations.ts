import type { ISpecAdaptation } from '../interfaces/i-spec-adaptation.js';

/**
 * Every adaptation, in the order it is applied (parity gate plan §4).
 *
 * @remarks
 * Empty since F19 (task 49): the header parameters of the reference spec (`anthropic-version`,
 * `anthropic-beta`, `x-api-key`) are written as optional params, so the adaptation that stripped them is gone.
 * `addInfoVersion` is not here: since D28 a spec without `info.version` is a Warning, so it builds.
 */
export const adaptations: readonly ISpecAdaptation[] = [];
