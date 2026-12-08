/**
 * Why the build wrote no new SDK for a parity fixture: what the M7 parity proof (tasks 633 and 634)
 * records instead of a parity result, as one fix row per refusing code.
 */
export interface IBuildRefusal {
  /** The fixture matrix row's `id`. */
  fixture: string;
  /** How the SDK was built: the built CLI's `stainlex build`, or core's one-writer pipeline. */
  route: string;
  /** The CLI's exit code; `null` when it was killed, never started, or the build ran in process. */
  exitCode: number | null;
  /** What the baseline is, as the fixture's input says: where it comes from and what it lacks. */
  baselineNote: string;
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
