/**
 * Which step of a config branch's flow conflicted (F37 branch table; ON-61).
 */
export enum ConfigBranchStep {
  /** Cherry-picking a `codegen/<B>` commit onto `integrated/<B>`. */
  integrate = 'integrate',
  /** Copying `<B>`'s own custom code onto its parent. */
  copy = 'copy',
}
