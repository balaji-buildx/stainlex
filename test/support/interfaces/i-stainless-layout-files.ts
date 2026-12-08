/**
 * The files one test layout writes into a built Stainless repository.
 */
export interface IStainlessLayoutFiles {
  /** Each file's path and content, committed on `generated`'s root commit (and so on the integrated branch). */
  readonly generatedFiles: ReadonlyArray<readonly [string, string]>;
  /** Each file's path and content, committed by the customer on the integrated branch only. */
  readonly customerFiles: ReadonlyArray<readonly [string, string]>;
  /** The integrated branch this layout forces (`main` for a repo never linked), or `null` to keep the option's. */
  readonly integratedBranch: string | null;
}
