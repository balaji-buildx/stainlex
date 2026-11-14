/** One part of a `multipart/form-data` body. */
export interface IMultipartPart {
  /** The form field's name. */
  readonly name: string;
  /** The uploaded file's name, or `null` for a plain field. */
  readonly fileName: string | null;
  /** The part's bytes. */
  readonly content: Buffer;
}

const partHeaderPattern = /name="(?<name>[^"]*)"(?:; filename="(?<fileName>[^"]*)")?/;
const boundaryPattern = /boundary=(?:"([^"]+)"|([^;]+))/;

/**
 * Reads one part from the bytes between two boundary markers.
 *
 * @param section - the bytes after a boundary marker and before the next.
 * @returns the part, or `null` when the section has no header block.
 */
function toPart(section: Buffer): IMultipartPart | null {
  const headerEnd = section.indexOf('\r\n\r\n');
  if (headerEnd === -1) {
    return null;
  }
  const header = partHeaderPattern.exec(section.subarray(0, headerEnd).toString('utf8'));
  return {
    name: header?.groups?.name ?? '',
    fileName: header?.groups?.fileName ?? null,
    // Each part's content ends with the CRLF that precedes the next boundary.
    content: section.subarray(headerEnd + 4, section.length - 2),
  };
}

/**
 * Splits a `multipart/form-data` body into its parts, binary-safe.
 *
 * @param body - the whole request body.
 * @param contentType - the request's `Content-Type`, which carries the boundary.
 * @returns the parts in order; empty when `contentType` names no boundary.
 */
export function parseMultipartForm(body: Buffer, contentType: string): readonly IMultipartPart[] {
  const boundary = boundaryPattern.exec(contentType);
  if (boundary === null) {
    return [];
  }
  const marker = Buffer.from(`--${boundary[1] ?? boundary[2] ?? ''}`);
  const parts: IMultipartPart[] = [];
  let start = body.indexOf(marker);
  while (start !== -1) {
    const next = body.indexOf(marker, start + marker.length);
    const part = next === -1 ? null : toPart(body.subarray(start + marker.length, next));
    if (part !== null) {
      parts.push(part);
    }
    start = next;
  }
  return parts;
}
