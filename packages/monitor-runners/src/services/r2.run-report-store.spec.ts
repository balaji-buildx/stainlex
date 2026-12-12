import { daemonReportsKept } from '@stainlex/monitor';
import { describe, expect, it } from 'vitest';

import { InMemoryR2Bucket } from './in-memory-r2.spec-support.js';
import { R2RunReportStore } from './r2.run-report-store.js';

const directory = 'r2://STAINLEX_MONITOR_REPORT_BUCKET/reports';
const reportKey = (index: number): string =>
  `reports/2026-12-12T${String(Math.floor(index / 60)).padStart(2, '0')}-${String(index % 60).padStart(2, '0')}-00.000Z.html`;

describe('R2RunReportStore (F48, M16 task 1031)', () => {
  it('writes the report whole as HTML under its key', async () => {
    const bucket = new InMemoryR2Bucket();

    await new R2RunReportStore(bucket).write(
      `r2://STAINLEX_MONITOR_REPORT_BUCKET/${reportKey(0)}`,
      ['<html>', 'run'],
    );

    expect(bucket.objects.get(reportKey(0))).toBe('<html>run');
    expect(bucket.contentTypes.get(reportKey(0))).toBe('text/html; charset=utf-8');
  });

  it('keeps the newest reports across list pages and leaves other keys alone', async () => {
    const bucket = new InMemoryR2Bucket();
    bucket.pageSize = 7;
    bucket.objects.set('reports/notes.txt', 'not a report');
    bucket.objects.set('reports/old/2026-01-01T00-00-00.000Z.html', 'deeper');
    for (let run = 0; run < 1030; run += 1) {
      bucket.objects.set(reportKey(run), `run ${run}`);
    }

    await new R2RunReportStore(bucket).prune(directory, daemonReportsKept);

    const kept = [...bucket.objects.keys()].filter((key) => /^reports\/[^/]+\.html$/.test(key));
    expect(kept.sort()).toEqual(Array.from({ length: 20 }, (_, index) => reportKey(1010 + index)));
    expect(bucket.objects.get('reports/notes.txt')).toBe('not a report');
    expect(bucket.objects.get('reports/old/2026-01-01T00-00-00.000Z.html')).toBe('deeper');
  });

  it('refuses a path that is not an r2:// path of an object', async () => {
    const store = new R2RunReportStore(new InMemoryR2Bucket());

    await expect(store.write('s3://bucket/reports/a.html', ['<html>'])).rejects.toThrow(
      'The report path is not an r2://<bucket>/<key> path',
    );
    await expect(store.prune('r2://STAINLEX_MONITOR_REPORT_BUCKET', 20)).rejects.toThrow(
      'The report path is not an r2://<bucket>/<key> path',
    );
  });

  it('rejects with the cause when a report cannot be written', async () => {
    const bucket = new InMemoryR2Bucket();
    bucket.failure = new Error('R2 unavailable');

    await expect(
      new R2RunReportStore(bucket).write(`r2://STAINLEX_MONITOR_REPORT_BUCKET/${reportKey(0)}`, [
        '<html>',
      ]),
    ).rejects.toThrow('R2 unavailable');
  });
});
