import type { JsonValue } from '@stainlex/config';

/** A JSON value as a typed Postman object holds it: an interface instance, a list or a leaf. */
type TJsonNode = JsonValue | object | undefined;

/**
 * Tells whether sending `value` would change nothing in `remote`: every field `value` sets holds the same value in
 * `remote`, lists have the same length and order, and a field `value` leaves unset (or `undefined`) is ignored.
 *
 * It is push's change test (design 2, §6): the Postman API adds its own fields to what it returns (a `uid` on each
 * item, `updatedAt` on `info`), and those must not read as a change.
 *
 * @param value - what push would send: the merged collection, or one merged request.
 * @param remote - what the Postman API returned for the same element.
 * @returns `true` when `remote` already holds everything `value` sets.
 */
export function isContainedIn(value: TJsonNode, remote: TJsonNode): boolean {
  if (typeof value !== 'object' || value === null) {
    return value === remote;
  }
  if (
    typeof remote !== 'object' ||
    remote === null ||
    Array.isArray(value) !== Array.isArray(remote)
  ) {
    return false;
  }
  // A list is compared as an object of its indexes, after its length.
  const remoteFields = new Map<string, TJsonNode>(Object.entries(remote));
  const isSameLength = !Array.isArray(value) || remoteFields.size === Object.keys(value).length;
  return (
    isSameLength &&
    Object.entries(value).every(
      ([key, field]: [string, TJsonNode]) =>
        field === undefined || isContainedIn(field, remoteFields.get(key)),
    )
  );
}

/**
 * Tells whether two values hold the same JSON: {@link isContainedIn} both ways, so a field set to `undefined` and a
 * field left out are the same.
 *
 * It compares what stainlex owns outright (a request's URL, method, headers, body and auth): a field only the remote
 * holds there, such as a header added by hand, is one push removes, so it is a change.
 *
 * @param value - one value.
 * @param other - the other value.
 * @returns `true` when neither holds a field the other lacks or sets differently.
 */
export function isSameJson(value: TJsonNode, other: TJsonNode): boolean {
  return isContainedIn(value, other) && isContainedIn(other, value);
}
