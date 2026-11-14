/**
 * A function of one statement, written on one line when it fits (gofmt then aligns its body with
 * its neighbours'), else over three (A:shared/constant/constants.go:170-212@80df704).
 */
export interface IGoOneLineFunction {
  /** Everything before the body's brace, for example `func (c Text) Default() Text`. */
  signature: string;
  /** The one statement, for example `return "text"`. */
  statement: string;
}
