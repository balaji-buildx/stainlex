import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ChildProcessService, childProcessKillGraceMs, EnvService } from '@stainlex/core';

import type { IMeasuredRun } from './interfaces/i-measured-run.js';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');

/** How long one measured run may take before its process tree is killed: 30 minutes. */
const runTimeoutMs = 1_800_000;

/**
 * The most characters kept of the CLI's output. The JSON report of a lint or build over thousands
 * of operations is tens of megabytes, and the benchmark needs all of it to count the diagnostics.
 */
const outputLimitChars = 1_000_000_000;

/**
 * The highest exit code that still means the CLI ran and reported: `0` is success and `1` is a run
 * with findings at or above `--fail-on`, which the full spec always has. `2` (usage) and `3`
 * (internal fault) mean nothing was measured, and a signal leaves no exit code at all.
 */
const highestReportingExitCode = 1;

/** The variable that tells the probe where to write the CLI process's peak memory. */
const rssFileVariable = 'STAINLEX_BENCHMARK_RSS_FILE';

/**
 * A module preloaded into the CLI process (`node --import`) that writes the process's own
 * `process.resourceUsage().maxRSS` to a file as it exits. Node reports no peak memory for a child,
 * so the child reports it itself; `exit` fires whatever way the CLI ends, and writes synchronously.
 */
const rssProbeUrl = `data:text/javascript,${encodeURIComponent(
  `process.on('exit', () => process.getBuiltinModule('node:fs').writeFileSync(process.env.${rssFileVariable}, String(process.resourceUsage().maxRSS)));`,
)}`;

const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs * 5);

/**
 * Runs one `stainlex` command in a project, in a child process under plain Node, and measures it.
 *
 * @param command - the CLI command, `lint` or `build`.
 * @param projectPath - the project directory holding `stainless.yml` and `.stainless/workspace.json`.
 * @returns the run's exit code, wall time, peak memory and output.
 * @throws Error when the CLI could not be started, ran past the time limit, was killed by a signal,
 *   or exited with a usage or internal-fault code.
 */
export async function measureCliRun(command: string, projectPath: string): Promise<IMeasuredRun> {
  const probeDirectory = mkdtempSync(join(tmpdir(), 'stainlex-benchmark-'));
  const rssFile = join(probeDirectory, 'max-rss-kb.txt');
  try {
    const startedAt = performance.now();
    const outcome = await childProcessService.run({
      command: process.execPath,
      args: ['--import', rssProbeUrl, cliPath, command, '--format', 'json'],
      cwd: projectPath,
      environment: { [rssFileVariable]: rssFile },
      timeoutMs: runTimeoutMs,
      outputLimitChars,
      isEnvironmentIsolated: false,
    });
    const wallMs = Math.round(performance.now() - startedAt);
    if (outcome.spawnError !== null || outcome.timedOut) {
      throw new Error(
        `stainlex ${command} did not finish: ${outcome.spawnError ?? 'it ran past the time limit'}.`,
      );
    }
    if (outcome.exitCode === null || outcome.exitCode > highestReportingExitCode) {
      const endedWith =
        outcome.exitCode === null
          ? `signal ${outcome.signal ?? 'unknown'}`
          : `exit code ${String(outcome.exitCode)}`;
      throw new Error(
        `stainlex ${command} ended with ${endedWith}, so nothing was measured. It ended with:
${outcome.output.slice(-2000)}`,
      );
    }
    return {
      exitCode: outcome.exitCode,
      wallMs,
      maxRssKb: Number(readFileSync(rssFile, 'utf8')),
      stdout: outcome.stdout,
      output: outcome.output.slice(-2000),
    };
  } finally {
    rmSync(probeDirectory, { recursive: true, force: true });
  }
}
