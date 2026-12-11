/**
 * When a step's script runs (F48, appendix A.2 `scripts`, appendix D.1 `IScriptRunRequest.phase`).
 */
export enum ScriptPhase {
  /** Before the request is sent; it may change the request and the variables. */
  before = 'before',
  /** After the response arrives; it may read the response, assert and set variables. */
  after = 'after',
}
