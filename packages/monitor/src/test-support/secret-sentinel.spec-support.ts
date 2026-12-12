import { readFile } from 'node:fs/promises';

import type { IScannedText } from '../interfaces/i-scanned-text.js';

/** The shape of every fake secret the specs plant: `sk_live_SENTINEL_<n>`. */
const sentinelPrefix = 'sk_live_SENTINEL_';

/**
 * Plants fake secrets in fixtures and the passed environment, then proves none reached a file, report or Slack
 * body (appendix §I). Every spec that writes or prints user data uses it.
 */
export class SecretSentinelScanner {
  /** The fake secret values, `sk_live_SENTINEL_1` to `sk_live_SENTINEL_<count>`. */
  readonly values: readonly string[];

  /**
   * @param count - how many sentinels to plant; at least one.
   */
  constructor(count = 3) {
    this.values = Array.from({ length: count }, (_, index) => `${sentinelPrefix}${index + 1}`);
  }

  /**
   * Reads files and reports the sentinels found in any of them.
   *
   * @param paths - the files a task wrote.
   * @returns one `path: value` line per leak; empty when none leaked.
   */
  async scanFiles(paths: readonly string[]): Promise<string[]> {
    const contents = await Promise.all(
      paths.map(async (path) => ({ name: path, text: await readFile(path, 'utf8') })),
    );
    return this.scanNamedTexts(contents);
  }

  /**
   * Reports the sentinels found in printed or sent texts.
   *
   * @param texts - report text, recorded Slack bodies, log lines.
   * @returns one `text <index>: value` line per leak; empty when none leaked.
   */
  scanTexts(texts: readonly string[]): string[] {
    return this.scanNamedTexts(texts.map((text, index) => ({ name: `text ${index}`, text })));
  }

  /** Every sentinel found in each named text, as `name: value`. */
  private scanNamedTexts(entries: readonly IScannedText[]): string[] {
    return entries.flatMap(({ name, text }) =>
      this.values.filter((value) => text.includes(value)).map((value) => `${name}: ${value}`),
    );
  }
}
