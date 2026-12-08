/**
 * The three branches of one config branch `<B>` (F37 branch table).
 */
export interface IConfigBranchNames {
  /** `codegen/<B>`: the config branch's generated output, and nothing else. */
  readonly codegenBranch: string;
  /** `integrated/<B>`: `codegen/<B>` plus the custom code inherited from the parent. */
  readonly integratedBranch: string;
  /** `<B>`: `integrated/<B>` plus the custom code of that branch alone. */
  readonly configBranch: string;
}
