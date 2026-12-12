import { describe, expect, it } from 'vitest';

import { D1RunLease } from './d1.run-lease.js';
import { InMemoryD1Database } from './in-memory-d1.spec-support.js';

const start = new Date('2026-12-12T10:00:00.000Z');

describe('D1RunLease', () => {
  it('grants the lease once and refuses a second holder', async () => {
    const lease = new D1RunLease(new InMemoryD1Database());

    expect(await lease.take('first', start)).toBe(true);
    expect(await lease.take('second', new Date(start.getTime() + 1000))).toBe(false);
  });

  it('grants an expired lease', async () => {
    const lease = new D1RunLease(new InMemoryD1Database());
    await lease.take('first', start);

    expect(await lease.take('second', new Date(start.getTime() + 900_000))).toBe(true);
  });

  it('gives back only its own lease', async () => {
    const lease = new D1RunLease(new InMemoryD1Database());
    await lease.take('first', start);
    const soon = new Date(start.getTime() + 1000);

    await lease.giveBack('second');
    expect(await lease.take('third', soon)).toBe(false);

    await lease.giveBack('first');
    expect(await lease.take('third', soon)).toBe(true);
  });
});
