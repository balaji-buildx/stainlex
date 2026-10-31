/**
 * The targets an extension scan judges `Config/NotYetHonoured` severity by (F2's tiers).
 */
export interface IExtensionScanContext {
  /** The targets the config enables, shipped or not. */
  enabledTargets: readonly string[];
  /** The enabled targets that also have a writer: the ones whose output an unhonoured extension would change. */
  generatedTargets: readonly string[];
}
