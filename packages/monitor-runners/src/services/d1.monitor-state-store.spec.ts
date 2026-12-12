import {
  AjvCompilingValidatorSource,
  MonitorCheckStatus,
  type IMonitorState,
} from '@stainlex/monitor';
import { describe, expect, it } from 'vitest';

import { D1MonitorStateStore } from './d1.monitor-state-store.js';
import { D1RunLease } from './d1.run-lease.js';
import { InMemoryD1Database } from './in-memory-d1.spec-support.js';

const now = new Date('2026-12-12T10:00:00.000Z');

function buildState(checkCount: number): IMonitorState {
  return {
    schemaVersion: 1,
    checks: Array.from({ length: checkCount }, (_unused, index) => ({
      name: `check-${index}`,
      lastRunAt: now.toISOString(),
      lastStatus: MonitorCheckStatus.passed,
      consecutiveFailures: 0,
      failingSince: null,
      scheduleIntervalMs: 60_000,
    })),
  };
}

function buildStore(database: InMemoryD1Database): D1MonitorStateStore {
  return new D1MonitorStateStore(database, new AjvCompilingValidatorSource(), { now: () => now });
}

describe('D1MonitorStateStore', () => {
  it('reads a missing object as empty state with no problem', async () => {
    const read = await buildStore(new InMemoryD1Database()).read('monitor-state.json');

    expect(read).toEqual({
      state: { schemaVersion: 1, checks: [] },
      problem: null,
      revision: null,
    });
  });

  it('writes what it reads back', async () => {
    const store = buildStore(new InMemoryD1Database());
    const written = await store.write('monitor-state.json', buildState(2), null);

    expect(written).toEqual({ isWritten: true, problem: null, isConflict: false });
    expect((await store.read('monitor-state.json')).state).toEqual(buildState(2));
  });

  it('reads a row that does not match the state format as empty state with a problem', async () => {
    const database = new InMemoryD1Database();
    database.document = '{"schemaVersion":2}';

    const read = await buildStore(database).read('monitor-state.json');

    expect(read.state.checks).toEqual([]);
    expect(read.problem).toContain('does not match the state format');
  });

  it('answers not written, never a conflict, when D1 rejects the write', async () => {
    const database = new InMemoryD1Database();
    database.isFailingWrites = true;

    const written = await buildStore(database).write('monitor-state.json', buildState(1), null);

    expect(written).toEqual({
      isWritten: false,
      problem: 'D1_ERROR: unavailable',
      isConflict: false,
    });
  });

  it.each([1, 50])(
    'writes 3 rows per run whatever the check count (%i checks)',
    async (checkCount) => {
      const database = new InMemoryD1Database();
      const lease = new D1RunLease(database);
      const store = buildStore(database);

      await lease.take('run-a', now);
      await store.read('monitor-state.json');
      await store.write('monitor-state.json', buildState(checkCount), null);
      await lease.giveBack('run-a');

      expect(database.rowsWritten).toBe(3);
    },
  );
});
