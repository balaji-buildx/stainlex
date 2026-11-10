/**
 * What a method's scope check reads besides the method. Unconfirmed name.
 */
export interface IMethodScopeContext {
  /** The client's security scheme names, sorted: what every written method must require. */
  schemeNames: readonly string[];
  /** The names of the models the skeleton writes, which a method's response must be one of. */
  writtenModelNames: readonly string[];
}
