/**
 * A Runscope enum name and the stainlex enum member it maps to (mapping page sections 2 to 4).
 *
 * @typeParam T - the stainlex enum.
 */
export interface IRunscopeNameMapping<T> {
  /** The stainlex member. */
  target: T;
  /** Whether a real export confirms the Runscope name; `false` means it is matched from the documented name. */
  confirmed: boolean;
}
