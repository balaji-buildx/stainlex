import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { DaemonHealthService, daemonHealthFileName } from '@stainlex/monitor';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repositoryRoot = join(import.meta.dirname, '..');
const scriptPath = join(repositoryRoot, 'docker/monitor/healthcheck.mjs');
const hourMs = 3_600_000;

/**
 * Runs the healthcheck script on a health file.
 *
 * @param healthPath - the file to give it as its argument.
 * @returns the script's exit status.
 */
function runHealthcheck(healthPath: string): number | null {
  return spawnSync(process.execPath, [scriptPath, healthPath], { encoding: 'utf8' }).status;
}

describe('the image healthcheck script', () => {
  let stateDir: string;
  let statePath: string;
  const health = new DaemonHealthService();

  beforeEach(() => {
    stateDir = mkdtempSync(join(tmpdir(), 'monitor-healthcheck-'));
    statePath = join(stateDir, 'state.json');
  });

  afterEach(() => {
    rmSync(stateDir, { recursive: true, force: true });
  });

  it('defaults to the file the daemon writes', () => {
    const source = readFileSync(scriptPath, 'utf8');
    const defaultPath = /const defaultHealthPath = '([^']+)'/u.exec(source)?.[1] ?? '';
    expect(basename(defaultPath)).toBe(daemonHealthFileName);
  });

  it('exits 0 before staleAfter', async () => {
    const writtenAt = new Date();
    const staleAfter = health.resolveStaleAfter(writtenAt, [], 0);
    await health.record(statePath, {
      writtenAt: writtenAt.toISOString(),
      staleAfter: staleAfter.toISOString(),
    });
    expect(runHealthcheck(join(stateDir, daemonHealthFileName))).toBe(0);
  });

  it('exits 1 after staleAfter', async () => {
    const writtenAt = new Date(Date.now() - hourMs);
    const staleAfter = health.resolveStaleAfter(writtenAt, [], 0);
    await health.record(statePath, {
      writtenAt: writtenAt.toISOString(),
      staleAfter: staleAfter.toISOString(),
    });
    expect(runHealthcheck(join(stateDir, daemonHealthFileName))).toBe(1);
  });

  it('exits 1 on a missing or invalid file', () => {
    const healthPath = join(stateDir, daemonHealthFileName);
    expect(runHealthcheck(healthPath)).toBe(1);
    for (const content of ['', '{', 'null', '{"writtenAt":"x"}', '{"staleAfter":"not a date"}']) {
      writeFileSync(healthPath, content);
      expect(runHealthcheck(healthPath)).toBe(1);
    }
  });
});
