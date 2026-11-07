import type { OutgoingHttpHeaders, ServerResponse } from 'node:http';

import { createByteCycle } from '../constants/byte-cycle.constant.js';
import { unmatchedRequestStatus } from '../constants/scripted-server.constant.js';
import type { IScriptedResponse } from '../interfaces/i-scripted-response.js';

/**
 * Writes the scripted server's answers that need no server state: a whole `respond` answer, a
 * `binary` byte-cycle body, and the headers every answer carries (unconfirmed name).
 *
 * @remarks
 * Split from `NodeScriptedServer`, which keeps the routing, the log and the timed `delayHeaders` and
 * `chunks` actions. Every answer carries `connection: close`, so each attempt of a retrying client
 * arrives on a fresh connection.
 */
export class ScriptedResponseWriterService {
  /**
   * Writes the status, headers and body, with `connection: close`.
   *
   * @param response - where the answer goes.
   * @param scriptedResponse - what to send. `rawBody` goes as written; `body` as JSON, with
   *   `content-type: application/json` unless the scripted headers name a content type.
   */
  writeResponse(response: ServerResponse, scriptedResponse: IScriptedResponse): void {
    const headers = this.toResponseHeaders(scriptedResponse);
    let payload = scriptedResponse.rawBody;
    if (payload === undefined && scriptedResponse.body !== undefined) {
      payload = JSON.stringify(scriptedResponse.body);
      const namesContentType = Object.keys(headers).some(
        (name) => name.toLowerCase() === 'content-type',
      );
      if (!namesContentType) {
        headers['content-type'] = 'application/json';
      }
    }
    // The loader requires `status` on `respond` and `delayHeaders`; 599 marks a hand-built route without one.
    response.writeHead(scriptedResponse.status ?? unmatchedRequestStatus, headers).end(payload);
  }

  /**
   * Copies the scripted headers and adds `connection: close`.
   *
   * @param scriptedResponse - the action whose headers are sent.
   * @returns the headers to write; a scripted `connection` header, in any case, is dropped.
   */
  toResponseHeaders(scriptedResponse: IScriptedResponse): OutgoingHttpHeaders {
    const headers: OutgoingHttpHeaders = {};
    for (const [name, value] of Object.entries(scriptedResponse.headers ?? {})) {
      if (name.toLowerCase() !== 'connection') {
        headers[name] = value;
      }
    }
    headers.connection = 'close';
    return headers;
  }

  /**
   * Writes a `binary` answer: the head with the scripted headers only, then the byte cycle of
   * `binary.size` in `binary.chunkSize` pieces, then the end.
   *
   * @remarks
   * Each write waits for `drain` when the socket's buffer is full, so a 1 MiB body never sits in
   * memory twice. With `hangAfterBytes`, the writes stop at that byte and the body is never ended: the
   * socket stays open until the client leaves or `stop` drops it. A closed response gets no further
   * writes. A `binary` response is not one `settle` waits for, because a hanging one never closes.
   *
   * No `content-length` is added: Node frames the body with `transfer-encoding: chunked`. When `stop`
   * drops a hanging socket mid-body, undici's `fetch` reports a clean end of a truncated body, because
   * it completes a `connection: close` message when the socket ends; with a `content-length` it
   * rejects with `terminated` instead. A scenario that needs the client to detect the truncation
   * scripts `content-length` in `headers`. Other targets' clients may differ.
   *
   * @param response - where the answer goes.
   * @param scriptedResponse - a `binary` action.
   * @returns resolves once the last piece is handed to the socket, or the response has closed.
   */
  async writeBinary(response: ServerResponse, scriptedResponse: IScriptedResponse): Promise<void> {
    // The loader requires `binary` on a `binary` action; an empty body marks a hand-built one without.
    const { size, chunkSize, hangAfterBytes } = scriptedResponse.binary ?? {
      size: 0,
      chunkSize: 1,
    };
    const bytes = createByteCycle(Math.min(size, hangAfterBytes ?? size));
    response.writeHead(
      scriptedResponse.status ?? unmatchedRequestStatus,
      this.toResponseHeaders(scriptedResponse),
    );
    for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
      if (response.destroyed) {
        return;
      }
      if (!response.write(bytes.subarray(offset, offset + chunkSize))) {
        await this.waitForDrainOrClose(response);
      }
    }
    if (hangAfterBytes === undefined) {
      response.end();
    }
  }

  /**
   * Waits until the socket can take more bytes or the response has closed, and leaves no listener
   * behind either way.
   *
   * @param response - the response whose last write returned `false`.
   * @returns resolves on the first of `drain` and `close`.
   */
  private waitForDrainOrClose(response: ServerResponse): Promise<void> {
    return new Promise((resolve) => {
      const settle = (): void => {
        response.off('drain', settle);
        response.off('close', settle);
        resolve();
      };
      response.once('drain', settle);
      response.once('close', settle);
    });
  }
}
