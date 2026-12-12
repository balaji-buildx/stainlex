/**
 * A record without the keys another one has.
 *
 * @param record - the record to filter; absent gives an empty one.
 * @param keys - the record whose keys are dropped.
 * @returns the remaining entries, in their order.
 */
export function withoutKeys<T>(
  record: Readonly<Record<string, T>> | undefined,
  keys: Readonly<Record<string, T>> | undefined,
): Record<string, T> {
  return Object.fromEntries(Object.entries(record ?? {}).filter(([key]) => !(key in (keys ?? {}))));
}
