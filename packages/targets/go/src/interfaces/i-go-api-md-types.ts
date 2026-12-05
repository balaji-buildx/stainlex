/** The types one resource declares, split as `api.md` lists them (`K api.md:3-9@4b86a0d`). */
export interface IGoApiMdTypes {
  /** The names of the params side, in declaration order: a params form, or an enum or union used by a request. */
  paramsTypeNames: readonly string[];
  /** The names of the response side, in declaration order, then each method's own response struct. */
  responseTypeNames: readonly string[];
}
