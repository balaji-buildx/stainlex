/**
 * One field of a runtime struct, by name and Go type, as a template slot writes it.
 */
export interface IGoFieldDeclaration {
  /** The field's name, for example `HTTPClient`. */
  name: string;
  /** Its Go type, for example `*http.Client`. */
  type: string;
}
