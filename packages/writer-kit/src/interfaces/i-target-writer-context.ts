/**
 * What a target writer needs besides the SDK model.
 *
 * @remarks
 * Kept to values that cannot be derived from the model, and carried as a context object so a later
 * addition does not change the `ITargetWriter.write` signature of every target.
 */
export interface ITargetWriterContext {
  /** The stainlex version that is generating the SDK, stamped into the generated files' headers. */
  generatorVersion: string;
}
