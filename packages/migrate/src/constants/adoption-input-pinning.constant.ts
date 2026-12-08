/**
 * Where a config repository keeps the workspace file whose `stainless_config` and `openapi_spec`
 * rung 4 follows, tried in order: scaleapi/scale-agentex keeps `stainless/workspace.json`
 * (reference SDKs v1 §3), and lightsparkdev/grid-api `.stainless/workspace.json` (reference SDKs
 * v2 §3). Other places are UNCONFIRMED.
 */
export const configWorkspaceFiles: readonly string[] = [
  'stainless/workspace.json',
  '.stainless/workspace.json',
];

/**
 * The SHA-256 a Stainless `openapi_spec_url` file name ends with, before its extension (reference
 * SDKs v1 §3: the hash of the transformed spec).
 */
export const specUrlHashPattern = /-([0-9a-f]{64})\.[a-z]+$/;

/**
 * The code raised for inputs the ladder could not pin (F4). A reasoned suppression of it is the
 * one confirmation `adopt` accepts in place of a pin (repo adoption §3, P6).
 */
export const inputsUnpinnedCode = 'Adoption/InputsUnpinned';

/**
 * The end of every `Adoption/InputsUnpinned` message that a reasoned suppression can settle
 * (repo adoption §3, P6).
 */
export const reasonedConfirmation =
  'Confirm the inputs with a diagnostics.ignored entry for Adoption/InputsUnpinned that gives a reason; an entry without one does not suppress it.';
