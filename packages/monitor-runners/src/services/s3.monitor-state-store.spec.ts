import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  JsonFileMonitorStateStore,
  MonitorCheckStatus,
  AjvCompilingValidatorSource,
  type IMonitorState,
} from '@stainlex/monitor';
import { afterEach, describe, expect, it } from 'vitest';

import { InMemoryS3ObjectClient } from './in-memory-s3.spec-support.js';
import { S3MonitorStateStore } from './s3.monitor-state-store.js';

const statePath = 's3://monitor-state/prod/state.json';
const validators = new AjvCompilingValidatorSource();
const directories: string[] = [];

const unsortedState: IMonitorState = {
  schemaVersion: 1,
  checks: [
    {
      scheduleIntervalMs: 60_000,
      failingSince: null,
      consecutiveFailures: 0,
      lastStatus: MonitorCheckStatus.passed,
      lastRunAt: '2026-12-12T00:00:00.000Z',
      name: 'zeta',
    },
    {
      name: 'alpha',
      lastRunAt: '2026-12-12T00:00:00.000Z',
      lastStatus: MonitorCheckStatus.passed,
      consecutiveFailures: 0,
      failingSince: null,
      scheduleIntervalMs: 60_000,
    },
  ],
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

describe('S3MonitorStateStore', () => {
  it('reads a missing object as empty state with no problem', async () => {
    const store = new S3MonitorStateStore(new InMemoryS3ObjectClient(), validators);

    const read = await store.read(statePath);

    expect(read).toEqual({
      state: { schemaVersion: 1, checks: [] },
      problem: null,
      revision: null,
    });
  });

  it('writes the same bytes as the file store', async () => {
    const client = new InMemoryS3ObjectClient();
    const directory = await mkdtemp(join(tmpdir(), 's3-state-'));
    directories.push(directory);
    const filePath = join(directory, 'state.json');

    const outcome = await new S3MonitorStateStore(client, validators).write(
      statePath,
      unsortedState,
      null,
    );
    await new JsonFileMonitorStateStore(validators).write(filePath, unsortedState, null);

    expect(outcome).toEqual({ isWritten: true, problem: null, isConflict: false });
    expect(client.objects.get('monitor-state/prod/state.json')).toBe(
      await readFile(filePath, 'utf8'),
    );
  });

  it('reads back what it wrote', async () => {
    const store = new S3MonitorStateStore(new InMemoryS3ObjectClient(), validators);
    await store.write(statePath, unsortedState, null);

    const read = await store.read(statePath);

    expect(read.problem).toBeNull();
    expect(read.state.checks.map((check) => check.name)).toEqual(['alpha', 'zeta']);
  });

  it('reports an access failure as the problem without the body', async () => {
    const client = new InMemoryS3ObjectClient();
    client.objects.set('monitor-state/prod/state.json', '{"secret":"body-text"}');
    client.failure = new Error('Access Denied');
    const store = new S3MonitorStateStore(client, validators);

    const read = await store.read(statePath);
    const outcome = await store.write(statePath, unsortedState, null);

    expect(read.state).toEqual({ schemaVersion: 1, checks: [] });
    expect(read.problem).toBe('Error: Access Denied');
    expect(read.isAccessFailure).toBe(true);
    expect(read.problem).not.toContain('body-text');
    expect(outcome).toEqual({
      isWritten: false,
      problem: 'Error: Access Denied',
      isConflict: false,
    });
  });

  it('reports a malformed path as the problem', async () => {
    const store = new S3MonitorStateStore(new InMemoryS3ObjectClient(), validators);

    const read = await store.read('/tmp/state.json');

    expect(read.problem).toBe('Error: the location is not of the form s3://<bucket>/<key>');
  });

  it('reports content that is not JSON as the problem without echoing it', async () => {
    const client = new InMemoryS3ObjectClient();
    client.objects.set('monitor-state/prod/state.json', 'secret-body-text');

    const read = await new S3MonitorStateStore(client, validators).read(statePath);

    expect(read.problem).toBe('it is not valid JSON');
    expect(read.isAccessFailure).toBeUndefined();
    expect(read.problem).not.toContain('secret-body-text');
  });

  it('reports content that is not a state as the problem without echoing it', async () => {
    const client = new InMemoryS3ObjectClient();
    client.objects.set('monitor-state/prod/state.json', '{"schemaVersion":1,"checks":"body-text"}');

    const read = await new S3MonitorStateStore(client, validators).read(statePath);

    expect(read.problem).toContain('does not match the state format');
    expect(read.problem).not.toContain('body-text');
  });
});
