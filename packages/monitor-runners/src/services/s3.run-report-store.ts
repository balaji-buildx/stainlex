import { isRunReportName, type IRunReportStore } from '@stainlex/monitor';

import type { IS3ObjectClient } from '../interfaces/i-s3-object-client.js';
import { parseS3Location } from './s3-location.function.js';

/**
 * Keeps the HTML run reports as S3 objects (F48, M16 design S-5 and §10): the Lambda runner's `IRunReportStore`,
 * its paths `s3://<bucket>/<key>`.
 *
 * @remarks
 * A `PutObject` is whole or nothing, so no temporary object is needed. Pruning lists the prefix and keeps the
 * newest run reports by name, never touching another key.
 */
export class S3RunReportStore implements IRunReportStore {
  /** @param client - the bucket's client. */
  constructor(private readonly client: IS3ObjectClient) {}

  /**
   * Writes one report.
   *
   * @param path - `s3://<bucket>/<key>`.
   * @param chunks - the report's text, in order.
   * @returns once the object is in place; rejects with the cause when it cannot be written.
   */
  async write(path: string, chunks: Iterable<string>): Promise<void> {
    const { bucket, key } = parseS3Location(path);
    await this.client.putObject(bucket, key, [...chunks].join(''), 'text/html; charset=utf-8');
  }

  /**
   * Deletes all but the newest `kept` run reports under a prefix; other keys are left alone.
   *
   * @param directory - `s3://<bucket>/<prefix>`.
   * @param kept - how many of the newest to keep.
   */
  async prune(directory: string, kept: number): Promise<void> {
    const { bucket, key } = parseS3Location(directory);
    const prefix = key === '' || key.endsWith('/') ? key : `${key}/`;
    const reportKeys = (await this.client.listKeys(bucket, prefix))
      .filter((listed) => isRunReportName(listed.slice(prefix.length)))
      .sort();
    await Promise.all(
      reportKeys
        .slice(0, Math.max(0, reportKeys.length - kept))
        .map((listed) => this.client.deleteObject(bucket, listed)),
    );
  }
}
