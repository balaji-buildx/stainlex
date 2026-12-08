/**
 * One method or property docstring of a resource module, keyed by its member, as the task 432-M
 * acceptance spec compares them.
 */
export interface IMemberDocstring {
  /** `<class>.<member>#<n>`, the class lower-cased: the n-th definition of the member in the class, an overload counting. */
  member: string;
  /** Its text up to `Args:`, or all of it when it has none, its lines joined. */
  text: string;
  /** Its `Args:` entries in written order, each without the blank lines after it. */
  entries: readonly string[];
  /** Whether its entries are exactly one blank line apart, the opening `Args:` line included. */
  isSpacedAsWritten: boolean;
}
