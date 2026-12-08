import type { IGoTestArgument } from './i-go-test-argument.js';

/** One params struct field a generated Go test sets (M5b task 466): its Go name and its value. */
export interface IGoTestFieldArgument extends IGoTestArgument {
  /** The field's Go name, for example `Name`. */
  name: string;
}
