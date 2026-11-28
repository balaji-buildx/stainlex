import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  request,
  type Server,
  type ServerResponse,
} from 'node:http';

import type { IInjectedResponse } from '../interfaces/i-injected-response.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import { isMultipartForm, readMultipartParts } from './multipart-body.js';

/** The status the proxy answers with when Prism cannot be reached, so the failure is visible. */
const upstreamUnreachableStatus = 599;

/**
 * Lower-cases and flattens incoming headers.
 *
 * @param headers - Node's parsed headers.
 * @returns one string per header, repeated values joined by `, `.
 */
function toHeaderRecord(headers: IncomingHttpHeaders): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, Array.isArray(value) ? value.join(', ') : value]],
    ),
  );
}

/**
 * Parses a request body as JSON, keeping the raw text when it is not JSON.
 *
 * @param text - the body.
 * @returns the parsed value, the text, or `null` for an empty body.
 */
function parseBody(text: string): unknown {
  if (text === '') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return text;
  }
}

/**
 * Records one request in the form the comparison reads. A multipart form body is recorded as its
 * parsed parts (`readMultipartParts`), any other as JSON or text.
 *
 * @param incoming - the request.
 * @param body - its body.
 * @returns the recorded request.
 */
async function toRecordedRequest(
  incoming: IncomingMessage,
  body: Buffer,
): Promise<IRecordedRequest> {
  const url = new URL(incoming.url ?? '/', 'http://recording-proxy');
  url.searchParams.sort();
  const contentType = incoming.headers['content-type'];
  return {
    method: incoming.method ?? '',
    path: url.pathname,
    query: url.searchParams.toString(),
    body: isMultipartForm(contentType)
      ? await readMultipartParts(body, contentType)
      : parseBody(body.toString('utf8')),
    headers: toHeaderRecord(incoming.headers),
  };
}

/**
 * Reads a request's whole body.
 *
 * @param incoming - the request.
 * @returns its bytes.
 */
function readBody(incoming: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
    incoming.on('end', () => resolve(Buffer.concat(chunks)));
    incoming.on('error', reject);
  });
}

/**
 * The recording proxy both SDKs talk to (parity gate plan §2). It records every request, then
 * answers with the next injected response or forwards the request to Prism.
 *
 * @remarks
 * One proxy serves every case, one SDK call at a time: {@link beginCall} clears the recording and
 * queues the call's injected responses, and {@link takeRecording} hands back what arrived.
 */
export class RecordingProxy {
  private readonly server: Server;

  private recording: IRecordedRequest[] = [];

  private injectedResponses: IInjectedResponse[] = [];

  private readonly delayTimers = new Set<NodeJS.Timeout>();

  /**
   * @param upstreamBaseUrl - Prism's origin, for example `http://127.0.0.1:4010`.
   */
  constructor(private readonly upstreamBaseUrl: URL) {
    this.server = createServer((incoming, outgoing) => {
      this.handle(incoming, outgoing).catch((error: unknown) => {
        this.fail(outgoing, error instanceof Error ? error.message : String(error));
      });
    });
  }

  /**
   * Starts listening.
   *
   * @param port - a free port on `127.0.0.1`, or `0` for one the system picks.
   * @returns the proxy's origin, with the port it is bound to.
   */
  async listen(port: number): Promise<string> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, '127.0.0.1', () => {
        this.server.off('error', reject);
        resolve();
      });
    });
    const address = this.server.address();
    const boundPort = address !== null && typeof address === 'object' ? address.port : port;
    return `http://127.0.0.1:${String(boundPort)}`;
  }

  /**
   * Starts one SDK call: clears the recording and queues the responses to inject.
   *
   * @param injectedResponses - sent in order, one per request, before forwarding resumes.
   */
  beginCall(injectedResponses: readonly IInjectedResponse[]): void {
    this.recording = [];
    this.injectedResponses = [...injectedResponses];
  }

  /**
   * Ends one SDK call.
   *
   * @returns every request received since {@link beginCall}, in arrival order.
   */
  takeRecording(): IRecordedRequest[] {
    return [...this.recording];
  }

  /**
   * Counts the injected responses no request has used since {@link beginCall}.
   *
   * @returns the number still queued.
   */
  countUnusedInjectedResponses(): number {
    return this.injectedResponses.length;
  }

  /**
   * Stops the proxy, dropping any delayed answer and open connection.
   */
  async close(): Promise<void> {
    for (const timer of this.delayTimers) {
      clearTimeout(timer);
    }
    this.server.closeAllConnections();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  private async handle(incoming: IncomingMessage, outgoing: ServerResponse): Promise<void> {
    const body = await readBody(incoming);
    this.recording.push(await toRecordedRequest(incoming, body));
    const injected = this.injectedResponses.shift();
    if (injected === undefined) {
      this.forward(incoming, body, outgoing);
    } else if (injected.delayMs === 0) {
      this.answer(injected, outgoing);
    } else {
      // A slow answer for timeout and abort cases. The client may give up first, so the answer is
      // only written while the connection is still open.
      const timer = setTimeout(() => {
        this.delayTimers.delete(timer);
        if (!outgoing.destroyed && !outgoing.writableEnded) {
          this.answer(injected, outgoing);
        }
      }, injected.delayMs);
      this.delayTimers.add(timer);
    }
  }

  private answer(injected: IInjectedResponse, outgoing: ServerResponse): void {
    outgoing.writeHead(injected.status, {
      'content-type': 'application/json',
      ...injected.headers,
    });
    outgoing.end(injected.body);
  }

  private forward(incoming: IncomingMessage, body: Buffer, outgoing: ServerResponse): void {
    const upstream = request(
      {
        host: this.upstreamBaseUrl.hostname,
        port: this.upstreamBaseUrl.port,
        method: incoming.method,
        path: incoming.url,
        headers: { ...incoming.headers, host: this.upstreamBaseUrl.host },
      },
      (upstreamResponse) => {
        outgoing.writeHead(
          upstreamResponse.statusCode ?? upstreamUnreachableStatus,
          upstreamResponse.headers,
        );
        upstreamResponse.pipe(outgoing);
      },
    );
    upstream.on('error', (error) => {
      this.fail(outgoing, `The recording proxy could not reach Prism: ${error.message}`);
    });
    upstream.end(body);
  }

  /**
   * Ends a response the proxy could not complete: with a visible status while nothing has been sent,
   * or by dropping the connection once headers are out, since a second status cannot be written.
   *
   * @param outgoing - the response.
   * @param reason - why, for the response body.
   */
  private fail(outgoing: ServerResponse, reason: string): void {
    if (outgoing.headersSent) {
      outgoing.destroy();
      return;
    }
    outgoing.writeHead(upstreamUnreachableStatus, { 'content-type': 'text/plain' });
    outgoing.end(reason);
  }
}
