import { createServer } from 'node:net';

import { WireRecordingUnavailableException } from '../exceptions/wire-recording-unavailable.exception.js';

/**
 * Finds a free ephemeral port on `127.0.0.1` for a server that must be told its port up front, such
 * as the mock server: binds port `0`, reads the port the system chose and frees it.
 *
 * @returns the port.
 * @throws WireRecordingUnavailableException when the system gives no TCP address.
 * @remarks
 * The port is free when this returns, and another process could take it before the mock binds it.
 * The mock server's adapter refuses a port that already accepts connections before it starts Prism
 * (`MockServerStartException`), and accepts a start only once Prism itself answers, so that race
 * fails loudly, never by recording another server. Its one retry is for a failed start, not for a
 * port in use.
 */
export async function reserveEphemeralPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve();
    });
  });
  const address = server.address();
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });
  if (address === null || typeof address === 'string') {
    throw new WireRecordingUnavailableException('the mock server', 'no free TCP port was given');
  }
  return address.port;
}
