/**
 * Writes RFC 6901 JSON pointers into the spec.
 *
 * @remarks
 * The one place the SDK model escapes a pointer segment (`~` as `~0`, `/` as `~1`), used both to
 * locate an operation for a finding and to turn a bare model name into a schema reference.
 * `@stainlex/openapi` formats pointers the same way internally but does not export that service.
 */
export class JsonPointerService {
  /**
   * Writes segments as a JSON pointer.
   *
   * @param segments - the plain, unescaped segments from the document root.
   * @returns the pointer without a leading `#`, for example `/paths/~1accounts/post`.
   */
  format(segments: readonly string[]): string {
    return segments
      .map((segment) => `/${segment.replaceAll('~', '~0').replaceAll('/', '~1')}`)
      .join('');
  }
}
