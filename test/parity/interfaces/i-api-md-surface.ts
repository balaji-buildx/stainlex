/**
 * The `api.md` type names a surface case checks, split by whether the spec has a component of that
 * name.
 */
export interface IApiMdSurface {
  /** The names the spec has as a component, each once, in `api.md` order. */
  checkedNames: string[];
  /** The names with no spec component: only the real config could produce them. */
  excludedNames: string[];
}
