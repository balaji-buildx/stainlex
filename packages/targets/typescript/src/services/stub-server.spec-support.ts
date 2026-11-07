import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';
import { vi } from 'vitest';

/** One request the stub server received. */
export interface IReceivedRequest {
  method: string;
  /** The path and query, for example `/cards?limit=10`. */
  url: string;
  /** The JSON body, the text of a body that is not JSON (a form), or `null` when none was sent. */
  body: unknown;
}

/** What the stub answers one request with. */
export interface IStubReply {
  body: unknown;
  headers?: Record<string, string>;
  /** The status, `200` when unset. */
  status?: number;
}

/** The stub's handler for one test. */
export type StubHandler = (request: IReceivedRequest, baseUrl: string) => IStubReply;

/** A local HTTP server on an ephemeral port that a generated SDK's client is pointed at. */
export interface IStubServer {
  /** The server's base URL, set once `start` resolves. */
  baseUrl: string;
  /** The requests received since the last `reset`. */
  received: IReceivedRequest[];
  /** The headers of each received request, in the order of `received`. */
  receivedHeaders: IncomingHttpHeaders[];
  /** Starts listening on `127.0.0.1`, on a free port. */
  start(): Promise<void>;
  /** Stops listening. */
  stop(): Promise<void>;
  /** Forgets the received requests and answers the next ones with `handler`. */
  reset(handler: StubHandler): void;
}

/** Reads a request's JSON body, its text when it is not JSON, or `null` when it has none. */
async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk as Uint8Array));
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text === '') {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * Creates a stub server that records every request and answers with the current handler.
 *
 * @returns the server, not yet started.
 */
export function createStubServer(): IStubServer {
  let server: Server | null = null;
  let handler: StubHandler = () => ({ body: {} });
  const stub: IStubServer = {
    baseUrl: '',
    received: [],
    receivedHeaders: [],
    async start(): Promise<void> {
      server = createServer((request: IncomingMessage, response: ServerResponse) => {
        void readBody(request).then((body) => {
          const entry = { method: request.method ?? '', url: request.url ?? '', body };
          stub.received.push(entry);
          stub.receivedHeaders.push(request.headers);
          const reply = handler(entry, stub.baseUrl);
          response.writeHead(reply.status ?? 200, {
            'content-type': 'application/json',
            ...reply.headers,
          });
          response.end(JSON.stringify(reply.body));
        });
      });
      const listening = server;
      await new Promise<void>((resolve) => {
        listening.listen(0, '127.0.0.1', resolve);
      });
      stub.baseUrl = `http://127.0.0.1:${(listening.address() as AddressInfo).port}`;
    },
    async stop(): Promise<void> {
      const closing = server;
      await new Promise<void>((resolve) => {
        if (closing === null) {
          resolve();
          return;
        }
        closing.close(() => {
          resolve();
        });
      });
    },
    reset(nextHandler: StubHandler): void {
      handler = nextHandler;
      stub.received = [];
      stub.receivedHeaders = [];
    },
  };
  return stub;
}

/**
 * Writes a generated SDK's sources to a fresh directory and imports its client module.
 *
 * @param files - the writer's output.
 * @param parentDirectory - an existing directory to create the SDK's directory in.
 * @returns the module `src/client.ts` exports, typed by the caller.
 */
export async function importGeneratedClient<TModule>(
  files: readonly IOutputFile[],
  parentDirectory: string,
): Promise<TModule> {
  const directory = mkdtempSync(join(parentDirectory, 'run-'));
  for (const file of files.filter(({ path }) => path.startsWith('src/'))) {
    const target = join(directory, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  return vi.importActual<TModule>(pathToFileURL(join(directory, 'src/client.ts')).href);
}
