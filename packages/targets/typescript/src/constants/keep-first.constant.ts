/**
 * Keeps the first of the items that share a key, in order (P3).
 *
 * @param items - the items, in order.
 * @param toKey - the key two items are the same by.
 * @returns the items, each key once, at its first position.
 */
export const keepFirst = <TItem>(
  items: readonly TItem[],
  toKey: (item: TItem) => string,
): TItem[] => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = toKey(item);
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
};
