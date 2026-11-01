import type { IJsonObject } from '@stainlex/config';
import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * How `transformSpec` ended: the spec after `openapi.transforms`, and the findings of the stages
 * that produced it (F42 `stainlex spec --transformed`).
 *
 * @remarks
 * The run stops after loading the spec: the SDK model is never built and nothing is written.
 */
export interface ISpecOutcome {
  /** Every finding of the run, in the collector's deterministic order (F4). */
  diagnostics: readonly IDiagnostic[];
  /**
   * The bundled document after `openapi.transforms`, before validation and normalisation, keys in
   * source order. `null` when the config or the spec is invalid, the workspace is pinned to another
   * generator version, or a Fatal stopped the run: a transformed spec cannot be produced then.
   */
  document: IJsonObject | null;
  /**
   * Whether the run failed: a diagnostic at or above `--fail-on`, or no document. The CLI exits `1`
   * when it is `true`.
   */
  isFailing: boolean;
}
