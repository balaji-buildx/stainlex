/**
 * The property names a response type is known to have (F34).
 */
export interface IResponsePropertyNames {
  /** The wire names of the properties the type declares, its composed models' included. */
  names: ReadonlySet<string>;
  /**
   * Whether the type may carry properties it does not declare: a union, an `unknown`, a model that
   * is not declared, or an object with additional properties. Such a type accepts any name.
   */
  isOpen: boolean;
}
