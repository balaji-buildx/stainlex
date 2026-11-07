import { readLines, requireBodyChunks, type Bytes } from './line';

/**
 * Reads a JSON Lines body: each non-empty line is one JSON value, yielded as it arrives.
 *
 * Leaving a `for await` loop early cancels the body, so the connection is released.
 */
export class JSONLDecoder<T> {
  /**
   * @param body - the body's chunks, read once.
   * @param controller - aborts the request the body belongs to.
   */
  constructor(
    private readonly body: AsyncIterable<Bytes>,
    readonly controller: AbortController,
  ) {}

  /**
   * Reads a response's body as JSON Lines. The body is not touched until the decoder is iterated.
   *
   * @throws {StainlexError} when the response has no body to read, after aborting the request.
   */
  static fromResponse<T>(response: Response, controller: AbortController): JSONLDecoder<T> {
    return new JSONLDecoder<T>(requireBodyChunks(response.body, controller), controller);
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    for await (const line of readLines(this.body)) {
      if (line !== '') {
        yield JSON.parse(line) as T;
      }
    }
  }
}
