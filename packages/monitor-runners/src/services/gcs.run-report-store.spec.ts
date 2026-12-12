import { daemonReportsKept } from '@stainlex/monitor';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeGcsServer } from './fake-gcs-server.spec-support.js';
import { GcsRunReportStore } from './gcs.run-report-store.js';
import { createGcsClient, FailingTokenProvider } from './gcs.spec-support.js';

describe('GcsRunReportStore (F48, M16 task 1040)', () => {
  let server: FakeGcsServer;
  let origin: string;
  let store: GcsRunReportStore;

  beforeEach(async () => {
    server = new FakeGcsServer();
    origin = await server.start();
    store = new GcsRunReportStore(createGcsClient(origin));
  });

  afterEach(async () => {
    await server.stop();
  });

  it('writes the report whole as text/html', async () => {
    await store.write('gs://report-bucket/reports/2026-01-01T00-00-00.000Z.html', ['<p>a', '</p>']);

    expect(server.textOf('report-bucket', 'reports/2026-01-01T00-00-00.000Z.html')).toBe(
      '<p>a</p>',
    );
  });

  it('overwrites a report of the same name', async () => {
    const path = 'gs://report-bucket/reports/2026-01-01T00-00-00.000Z.html';
    await store.write(path, ['first']);
    await store.write(path, ['second']);

    expect(server.textOf('report-bucket', 'reports/2026-01-01T00-00-00.000Z.html')).toBe('second');
  });

  it('rejects with the cause, not an uncaught token error, when the token fails', async () => {
    const failing = new GcsRunReportStore(createGcsClient(origin, new FailingTokenProvider()));

    await expect(failing.write('gs://report-bucket/reports/a.html', ['x'])).rejects.toThrow(
      /metadata server/,
    );
  });

  it('rejects, naming the cause, when the write fails', async () => {
    server.failNextWriteWith = 503;

    await expect(
      store.write('gs://report-bucket/reports/2026-01-01T00-00-00.000Z.html', ['x']),
    ).rejects.toThrow(/503/);
  });

  it('keeps the newest 20 reports after 25 runs', async () => {
    for (let run = 0; run < 25; run += 1) {
      const name = `2026-01-01T00-00-${String(run).padStart(2, '0')}.000Z.html`;
      await store.write(`gs://report-bucket/reports/${name}`, [`run ${String(run)}`]);
    }
    server.seed('report-bucket', 'reports/notes.txt', 'keep me');
    server.seed('report-bucket', 'reports/nested/2026-01-01T00-00-00.000Z.html', 'keep me too');

    await store.prune('gs://report-bucket/reports', daemonReportsKept);

    const kept = server
      .namesUnder('report-bucket', 'reports/')
      .filter((name) => !name.includes('notes') && !name.includes('nested'));
    expect(kept).toHaveLength(20);
    expect(kept[0]).toBe('reports/2026-01-01T00-00-05.000Z.html');
    expect(server.textOf('report-bucket', 'reports/notes.txt')).toBe('keep me');
    expect(server.textOf('report-bucket', 'reports/nested/2026-01-01T00-00-00.000Z.html')).toBe(
      'keep me too',
    );
  });
});
