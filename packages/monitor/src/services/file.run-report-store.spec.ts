import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { FileRunReportStore } from './file.run-report-store.js';
import { toRunReportName } from './run-report-name.function.js';

const directories: string[] = [];
const startInstant = new Date('2026-01-01T00:00:00.000Z');
const minuteMs = 60_000;

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** A new empty directory, removed after the spec. */
function makeDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-run-report-store-'));
  directories.push(directory);
  return directory;
}

/** The report name of a run started `offsetMs` after the start instant. */
function reportNameAt(offsetMs: number): string {
  return toRunReportName(new Date(startInstant.getTime() + offsetMs));
}

/** Chunks that fail after the first, as a render that throws would. */
function* failingChunks(): Generator<string> {
  yield '<!DOCTYPE html>';
  throw new Error('render failed');
}

describe('FileRunReportStore (F48, M16 task 1005)', () => {
  it('writes the chunks whole and leaves no temporary file', async () => {
    const path = join(makeDirectory(), 'nested', 'report.html');
    await new FileRunReportStore().write(path, ['<p>', 'one', '</p>\n']);

    expect(readFileSync(path, 'utf8')).toBe('<p>one</p>\n');
    expect(existsSync(`${path}.tmp`)).toBe(false);
  });

  it('rejects and leaves neither the report nor a temporary file when the chunks fail', async () => {
    const path = join(makeDirectory(), 'report.html');
    await expect(new FileRunReportStore().write(path, failingChunks())).rejects.toThrow(
      'render failed',
    );

    expect(existsSync(path)).toBe(false);
    expect(existsSync(`${path}.tmp`)).toBe(false);
  });

  it('keeps the newest 20 reports', async () => {
    const directory = makeDirectory();
    const store = new FileRunReportStore();
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'notes.txt'), 'kept');
    for (let run = 0; run < 25; run += 1) {
      await store.write(join(directory, reportNameAt(run * minuteMs)), ['<p>run</p>\n']);
      await store.prune(directory, 20);
    }

    const expected = Array.from({ length: 20 }, (_, index) => reportNameAt((index + 5) * minuteMs));
    expect(readdirSync(directory).sort()).toEqual([...expected, 'notes.txt']);
  });
});
