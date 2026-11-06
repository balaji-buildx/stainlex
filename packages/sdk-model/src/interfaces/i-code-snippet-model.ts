/**
 * One hand-written snippet of code, for one target (F8, F36).
 */
export interface ICodeSnippetModel {
  /** The language it is written in, as the spec names it, for example `typescript` or `python`. */
  target: string;
  /** The code, exactly as written. */
  code: string;
}
