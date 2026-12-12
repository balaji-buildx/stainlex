import { isRunReportName, type IRunReportStore } from '@stainlex/monitor';

import type { IGcsObjectClient } from '../interfaces/i-gcs-object-client.js';
import { parseGcsPath } from './gcs-path.function.js';

/** The generation `ifGenerationMatch` takes to write only when no live object of the name exists (G17). */
const absentGeneration = '0';

/**
 * Keeps the HTML run reports as Cloud Storage objects (F48, M16 task 1040), for the Cloud Run runner.
 *
 * @remarks
 * An upload is whole or not at all, so no partial report exists. A report is created only if absent: its name is its
 * run's UTC start time, so a name that already exists is a repeat of the same run. Pruning keeps the newest run
 * reports directly under the prefix by name and never touches another object.
 */
export class GcsRunReportStore implements IRunReportStore {
  /** @param client - makes the Cloud Storage calls. */
  constructor(private readonly client: IGcsObjectClient) {}

  /**
   * Writes one report.
   *
   * @param path - the `gs://<bucket>/<object>` path of the report.
   * @param chunks - the report's text, in order.
   * @returns once the object is in place; rejects with the cause when it cannot be written.
   */
  async write(path: string, chunks: Iterable<string>): Promise<void> {
    const location = parseGcsPath(path);
    if (location === null || location.name === '') {
      throw new Error('The report path is not a gs:// path of an object');
    }
    const result = await this.client.write({
      bucket: location.bucket,
      name: location.name,
      body: [...chunks].join(''),
      contentType: 'text/html; charset=utf-8',
      ifGenerationMatch: absentGeneration,
    });
    if (!result.isWritten) {
      throw new Error(result.problem ?? 'The report was not written');
    }
  }

  /**
   * Deletes all but the newest `kept` run reports under a prefix; other objects, and reports in deeper folders, are
   * left alone.
   *
   * @param directory - the `gs://<bucket>/<prefix>` path of the reports.
   * @param kept - how many of the newest to keep.
   */
  async prune(directory: string, kept: number): Promise<void> {
    const location = parseGcsPath(directory);
    if (location === null) {
      throw new Error('The report directory is not a gs:// path');
    }
    const prefix = location.name === '' ? '' : `${location.name}/`;
    const names = (await this.client.list(location.bucket, prefix))
      .filter((name) => {
        const own = name.slice(prefix.length);
        return !own.includes('/') && isRunReportName(own);
      })
      .sort();
    await Promise.all(
      names
        .slice(0, Math.max(0, names.length - kept))
        .map((name) => this.client.delete(location.bucket, name)),
    );
  }
}
