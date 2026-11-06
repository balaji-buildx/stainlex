import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { buffer } from 'node:stream/consumers';

import { scriptedServerHost } from '../constants/scripted-server.constant.js';
import type { IRecordedPart } from '../interfaces/i-recorded-part.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';

/** The body fields of a recorded request, which this service fills once the body has arrived. */
type RecordedBody = Pick<IRecordedRequest, 'body' | 'bodySize' | 'bodySha256' | 'parts'>;

/** The media type whose bodies are split into parts. */
const multipartMediaType = 'multipart/form-data';

/**
 * Reads a request body for the scripted server's log: its text, size and hash, and, for a
 * `multipart/form-data` body, its parts (M2b task 64, MB-10) (unconfirmed name).
 *
 * @remarks
 * Parts are parsed by the platform's own `Request.formData()`, never by a hand-written parser, so the
 * harness accepts exactly what a fetch-based server would. A part's order is the wire order. The
 * boundary is never recorded, so it is never compared.
 */
export class RequestBodyService {
  /** The log fields of a request whose body has not been read yet: no bytes. */
  readonly emptyBody: RecordedBody = {
    body: '',
    bodySize: 0,
    bodySha256: this.hash(new Uint8Array()),
    parts: null,
  };

  /**
   * Reads the whole body and describes it.
   *
   * @param request - the request, whose body has not been consumed.
   * @returns the body as UTF-8 text, its byte count and SHA-256, and its parts.
   * @throws when the client aborts mid-body; the caller leaves the log entry as it was.
   */
  async readRecordedBody(request: IncomingMessage): Promise<RecordedBody> {
    const bytes = await buffer(request);
    return {
      body: bytes.toString('utf8'),
      bodySize: bytes.byteLength,
      bodySha256: this.hash(bytes),
      parts: await this.readParts(request, bytes),
    };
  }

  /**
   * Splits a `multipart/form-data` body into parts.
   *
   * @param request - the request, for its method, path and content type.
   * @param bytes - the body.
   * @returns the parts in wire order; `null` for another content type or a body that does not parse,
   *   which still leaves the text, size and hash in the log for the failure message.
   */
  private async readParts(
    request: IncomingMessage,
    bytes: Buffer,
  ): Promise<IRecordedPart[] | null> {
    const contentType = request.headers['content-type'] ?? '';
    if (contentType.split(';')[0]?.trim().toLowerCase() !== multipartMediaType) {
      return null;
    }
    try {
      const form = await new Request(`http://${scriptedServerHost}${request.url ?? '/'}`, {
        method: request.method ?? 'POST',
        headers: { 'content-type': contentType },
        body: bytes,
      }).formData();
      return await Promise.all([...form].map(([name, value]) => this.toRecordedPart(name, value)));
    } catch {
      return null;
    }
  }

  /**
   * Describes one parsed part.
   *
   * @param name - the part's field name.
   * @param value - a text part's value, or a file part's `File`.
   * @returns the part's log entry.
   */
  private async toRecordedPart(name: string, value: string | File): Promise<IRecordedPart> {
    if (typeof value === 'string') {
      const bytes = Buffer.from(value, 'utf8');
      const size = bytes.byteLength;
      return {
        name,
        filename: null,
        contentType: null,
        size,
        sha256: this.hash(bytes),
        text: value,
      };
    }
    const bytes = new Uint8Array(await value.arrayBuffer());
    return {
      name,
      filename: value.name,
      contentType: value.type === '' ? null : value.type,
      size: bytes.byteLength,
      sha256: this.hash(bytes),
      text: null,
    };
  }

  /**
   * @param bytes - the bytes to hash.
   * @returns their lower-case hex SHA-256.
   */
  private hash(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
  }
}
