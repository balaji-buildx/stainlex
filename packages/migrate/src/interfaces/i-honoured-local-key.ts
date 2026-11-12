/**
 * A key the key map marks "honoured (local)", with the diagnostic it raises.
 */
export interface IHonouredLocalKey {
  /** The key, in key-path notation. */
  readonly keyPath: string;
  /** The diagnostic code the key map says the key raises. */
  readonly diagnosticCode: string;
}
