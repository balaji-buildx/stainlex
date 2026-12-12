import { isRunReportName, type IRunReportStore } from '@stainlex/monitor';

import type { IR2Bucket } from '../interfaces/i-r2-bucket.js';

/** The most keys one R2 `delete` takes (facts G9). */
const r2DeleteKeysMax = 1000;

/** An `r2://<bucket>/<key>` path: the bucket segment, then the key. */
const r2PathPattern = /^r2:\/\/[^/]+\/(.+)$/;

/**
 * Keeps the HTML run reports as R2 objects (F48, M16 design §10, appendix §C.3): the Workers runner's
 * `IRunReportStore`, its paths `r2://<bucket>/<key>`.
 *
 * @remarks
 * The binding is bound to one bucket, so the path's bucket segment only names it on the Slack card. A `put` is whole
 * or nothing, so no partial report exists. Pruning lists the prefix page by page and keeps the newest run reports
 * directly under it by name, never touching another key.
 */
export class R2RunReportStore implements IRunReportStore {
  /** @param bucket - the Worker's R2 binding. */
  constructor(private readonly bucket: IR2Bucket) {}

  /**
   * Writes one report.
   *
   * @param path - `r2://<bucket>/<key>`.
   * @param chunks - the report's text, in order.
   * @returns once the object is in place; rejects with the cause when it cannot be written.
   * @throws Error when the path is not an `r2://<bucket>/<key>` path.
   */
  async write(path: string, chunks: Iterable<string>): Promise<void> {
    await this.bucket.put(this.toKey(path), [...chunks].join(''), {
      httpMetadata: { contentType: 'text/html; charset=utf-8' },
    });
  }

  /**
   * Deletes all but the newest `kept` run reports directly under a prefix; other keys are left alone.
   *
   * @param directory - `r2://<bucket>/<prefix>`.
   * @param kept - how many of the newest to keep.
   * @throws Error when the directory is not an `r2://<bucket>/<prefix>` path.
   */
  async prune(directory: string, kept: number): Promise<void> {
    const prefix = `${this.toKey(directory).replace(/\/$/, '')}/`;
    const reportKeys = (await this.listKeys(prefix))
      .filter((key) => isRunReportName(key.slice(prefix.length)))
      .sort();
    const stale = reportKeys.slice(0, Math.max(0, reportKeys.length - kept));
    const batches: string[][] = [];
    for (let start = 0; start < stale.length; start += r2DeleteKeysMax) {
      batches.push(stale.slice(start, start + r2DeleteKeysMax));
    }
    await Promise.all(batches.map((batch) => this.bucket.delete(batch)));
  }

  private async listKeys(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.bucket.list(cursor === undefined ? { prefix } : { prefix, cursor });
      keys.push(...page.objects.map(({ key }) => key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor !== undefined);
    return keys;
  }

  private toKey(path: string): string {
    const key = r2PathPattern.exec(path)?.[1];
    if (key === undefined) {
      throw new Error('The report path is not an r2://<bucket>/<key> path');
    }
    return key;
  }
}
