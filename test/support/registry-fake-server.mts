import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type {
  IFakeRegistry,
  IRecordedRegistryRequest,
  IRegistryReply,
} from './interfaces/i-registry-fakes.js';

/** The only host any registry fake binds to. */
const loopbackHost = '127.0.0.1';

/** A fake's router: one request's method, target, body and `Content-Type` in, the reply out. */
export type RegistryRouter = (
  method: string,
  target: string,
  body: Buffer,
  contentType: string,
) => IRegistryReply | Promise<IRegistryReply>;

/** The answer for a target no route serves. */
export const notFoundReply: IRegistryReply = {
  status: 404,
  contentType: 'application/json',
  body: '{"error":"not found"}',
};

/**
 * Builds a JSON reply.
 *
 * @param status - the HTTP status.
 * @param body - the value to serialise.
 * @returns the reply.
 */
export function toJsonReply(status: number, body: object): IRegistryReply {
  return { status, contentType: 'application/json', body: JSON.stringify(body) };
}

/**
 * Reads a whole request body.
 *
 * @param request - the request.
 * @returns the body bytes.
 */
async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/**
 * Starts a loopback HTTP server that records each request and answers it with `route`.
 *
 * @param route - the fake's router.
 * @returns the server's origin, its request log and its stop function.
 * @remarks
 * Bound to `127.0.0.1` on an ephemeral port, so no fake can be reached from another machine. A router
 * that throws makes the server answer `500` and keep listening, so one bad request never hangs the
 * client the spec is driving.
 */
export async function startRegistryServer(route: RegistryRouter): Promise<IFakeRegistry> {
  const requests: IRecordedRegistryRequest[] = [];
  const server: Server = createServer((request, response) => {
    void (async (): Promise<void> => {
      const method = request.method ?? 'GET';
      const target = request.url ?? '/';
      requests.push({ method, path: target, authorization: request.headers.authorization ?? null });
      const body = await readBody(request);
      const contentType = request.headers['content-type'] ?? '';
      const reply = await Promise.resolve(route(method, target, body, contentType)).catch(
        (): IRegistryReply => ({ status: 500, contentType: 'text/plain', body: 'fake failed' }),
      );
      response.writeHead(reply.status, {
        'content-type': reply.contentType,
        ...(reply.location === undefined ? {} : { location: reply.location }),
      });
      response.end(reply.body);
    })();
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, loopbackHost, resolve);
  });
  // A server listening on a TCP host always reports an `AddressInfo`, never a pipe name or null.
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://${loopbackHost}:${port}`,
    requests,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
