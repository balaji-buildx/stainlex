/** A parsed JSON value: what `JSON.parse` yields, typed. */
export type ReleaseJsonValue =
  string | number | boolean | null | readonly ReleaseJsonValue[] | IReleaseJsonObject;

/** A parsed JSON object, its keys in the order the file gave them. */
export interface IReleaseJsonObject {
  readonly [key: string]: ReleaseJsonValue;
}
