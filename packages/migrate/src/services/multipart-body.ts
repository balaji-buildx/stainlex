import type { IRecordedPart } from '../interfaces/i-recorded-part.js';

/** The media type of a multipart form body, whose parts are compared rather than its bytes. */
const multipartFormMediaType = 'multipart/form-data';

/**
 * Reads a recorded body as the request aspect compares it: a `multipart/form-data` body as its
 * parsed parts, never its bytes, because each SDK picks its own boundary (F15, task 69).
 *
 * @param body - the body's bytes.
 * @param contentType - the request's `content-type`, with its boundary.
 * @returns the parts, in field-name order; parts of one name keep the order they were sent in.
 *   The name order is the comparison's, because the generated runtime appends parts in body key
 *   order where the reference SDK appends them as their uploads finish (task 68).
 */
export async function readMultipartParts(
  body: Buffer,
  contentType: string,
): Promise<IRecordedPart[]> {
  const form = await new Response(new Uint8Array(body), {
    headers: { 'content-type': contentType },
  }).formData();
  const parts = await Promise.all(
    [...form.entries()].map(async ([name, value]): Promise<IRecordedPart> =>
      typeof value === 'string'
        ? { name, fileName: null, type: null, text: value }
        : { name, fileName: value.name, type: value.type, text: await value.text() },
    ),
  );
  return parts.sort((left, right) => left.name.localeCompare(right.name));
}

/**
 * Says whether a request's body is a multipart form, by its `content-type`.
 *
 * @param contentType - the request's `content-type`, or `undefined` for none.
 * @returns `true` for `multipart/form-data`, whatever its parameters.
 */
export function isMultipartForm(contentType: string | undefined): contentType is string {
  return contentType?.toLowerCase().startsWith(multipartFormMediaType) === true;
}
