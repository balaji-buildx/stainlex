/**
 * One step of a JSONPath of the supported subset (appendix A.4): a member name or an array index.
 *
 * @remarks
 * Exactly one of `key` and `index` is non-null.
 */
export interface IJsonPathSegment {
  /** The member name of `.name` or `['name']`; `null` for an index. */
  key: string | null;
  /** The index of `[n]` or `[-n]`; negative counts from the end; `null` for a name. */
  index: number | null;
}
