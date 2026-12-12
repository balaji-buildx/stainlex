import { FakeClock, LoopbackOnlyHttpRequester } from '@stainlex/monitor/test-support';
import { NodeHttpRequester } from '@stainlex/monitor';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeGcsServer } from './fake-gcs-server.spec-support.js';
import { GcpMetadataTokenProvider } from './gcp-metadata-token-provider.service.js';

describe('GcpMetadataTokenProvider (F48, M16 task 1040)', () => {
  let server: FakeGcsServer;
  const clock = new FakeClock();
  let provider: GcpMetadataTokenProvider;

  beforeEach(async () => {
    server = new FakeGcsServer();
    const origin = await server.start();
    provider = new GcpMetadataTokenProvider(
      new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
      clock,
      origin,
    );
  });

  afterEach(async () => {
    await server.stop();
  });

  it('fetches one token per expiry', async () => {
    const first = await provider.getToken();
    const second = await provider.getToken();
    expect(second).toBe(first);
    expect(server.tokensIssued).toBe(1);
    expect(server.requests[0]?.metadataFlavor).toBe('Google');

    clock.advance(3600 * 1000);
    const third = await provider.getToken();

    expect(third).not.toBe(first);
    expect(server.tokensIssued).toBe(2);
  });

  it('refetches inside the expiry margin and shares one fetch between concurrent callers', async () => {
    await Promise.all([provider.getToken(), provider.getToken()]);
    expect(server.tokensIssued).toBe(1);

    clock.advance(3600 * 1000 - 30_000);
    await provider.getToken();

    expect(server.tokensIssued).toBe(2);
  });

  it('rejects naming the cause when the metadata server cannot be reached', async () => {
    const unreachable = new GcpMetadataTokenProvider(
      new LoopbackOnlyHttpRequester(new NodeHttpRequester(clock)),
      clock,
      'http://127.0.0.1:1',
    );

    await expect(unreachable.getToken()).rejects.toThrow(/metadata server/);
  });
});
