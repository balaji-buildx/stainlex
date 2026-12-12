import { daemonReportsKept, toRunReportName } from '@stainlex/monitor';
import { describe, expect, it } from 'vitest';

import { InMemoryS3ObjectClient } from './in-memory-s3.spec-support.js';
import { S3RunReportStore } from './s3.run-report-store.js';

const directory = 's3://monitor-state/prod/reports';
const reportKey = (index: number): string =>
  `prod/reports/${toRunReportName(new Date(Date.UTC(2026, 11, 12, 0, index)))}`;

describe('S3RunReportStore', () => {
  it('keeps the newest 20 reports after 25 runs', async () => {
    const client = new InMemoryS3ObjectClient();
    client.objects.set('monitor-state/prod/reports/notes.txt', 'not a report');
    const store = new S3RunReportStore(client);

    for (let run = 0; run < 25; run += 1) {
      await store.write(`s3://monitor-state/${reportKey(run)}`, ['<html>', `run ${run}`]);
      await store.prune(directory, daemonReportsKept);
    }

    const kept = [...client.objects.keys()].filter((key) => key.endsWith('.html')).sort();
    expect(kept).toHaveLength(20);
    expect(kept[0]).toBe(`monitor-state/${reportKey(5)}`);
    expect(kept[19]).toBe(`monitor-state/${reportKey(24)}`);
    expect(client.objects.get('monitor-state/prod/reports/notes.txt')).toBe('not a report');
    expect(client.objects.get(`monitor-state/${reportKey(24)}`)).toBe('<html>run 24');
  });

  it('rejects with the cause when a report cannot be written', async () => {
    const client = new InMemoryS3ObjectClient();
    client.failure = new Error('Access Denied');

    await expect(
      new S3RunReportStore(client).write(`s3://monitor-state/${reportKey(0)}`, ['<html>']),
    ).rejects.toThrow('Access Denied');
  });
});
