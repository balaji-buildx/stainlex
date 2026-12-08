/**
 * One SDK tree a wire recording runs the suite in, with the variables only that tree's run gets.
 */
export interface IWireRecordingTree {
  /** The tree's root directory. It is only read. */
  readonly directory: string;
  /**
   * Variables this tree's commands get on top of the request's own, such as the `PYTHONPATH` that
   * makes a Python suite import this tree's package and no other. Empty when none.
   */
  readonly environment: Readonly<Record<string, string>>;
}
