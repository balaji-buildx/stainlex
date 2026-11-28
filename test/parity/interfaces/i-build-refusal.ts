/**
 * Why `stainlex build` wrote no new SDK for a parity fixture: what the TS parity proof (task 633)
 * records instead of a parity result, as one fix row per refusing code.
 */
export interface IBuildRefusal {
  /** The fixture matrix row's `id`. */
  fixture: string;
  /** The CLI's exit code, or `null` when it was killed or never started. */
  exitCode: number | null;
  /** Each refusing (error or fatal) code with how often it was raised, sorted by code. */
  refusingCodes: IRefusingCode[];
}

/**
 * One diagnostic code that refused a build, with every message it was raised with.
 */
export interface IRefusingCode {
  /** The code, for example `Config/NotYetHonoured`. */
  code: string;
  /** How many times it was raised. */
  count: number;
  /** Its distinct messages, sorted. */
  messages: string[];
}
