/**
 * One refusing code and how often the build raised it.
 */
export interface IExpectedRefusingCode {
  /** The code. */
  code: string;
  /** How many times it was raised. */
  count: number;
}
