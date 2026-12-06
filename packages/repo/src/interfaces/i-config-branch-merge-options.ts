import type { IIntegratedTreeCheck } from '../ports/integrated-tree-check.port.js';

/**
 * How a config branch's merge into its parent is vetted and published (F37 branch table; F40
 * `merge` mode).
 */
export interface IConfigBranchMergeOptions {
  /**
   * The target's type check, which the copy passes before the parent moves to it (post-merge
   * vetting with the G2 verdict order, as every pick onto the integrated branch passes it).
   */
  readonly treeCheck: IIntegratedTreeCheck;
  /** Whether the parent is pushed to `origin`, fast-forward only, once the copy has landed. */
  readonly isPushing: boolean;
}
