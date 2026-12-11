/**
 * Scripts that run around a step, in the sandbox (F48, appendix A.2).
 */
export interface IMonitorStepScriptsConfig {
  /** Source run before the step. */
  before?: string;
  /** Source run after the step. */
  after?: string;
}
