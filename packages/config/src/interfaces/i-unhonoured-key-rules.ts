/**
 * The key lists `UnhonouredKeyReportService` judges each key by, injected so a test can give its own.
 */
export interface IUnhonouredKeyRules {
  /** The patterns stainlex honours today (`honouredKeys`). */
  honouredKeys: readonly string[];
  /** The D22 patterns, which stay Warnings (`undocumentedEffectKeys`). */
  undocumentedEffectKeys: readonly string[];
  /**
   * The keys reported only when set off their documented default, with that default
   * (`documentedDefaultKeys`, M5b task 460).
   */
  documentedDefaultKeys: ReadonlyMap<string, boolean>;
}
