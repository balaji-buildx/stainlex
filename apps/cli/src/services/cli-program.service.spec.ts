import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import {
  ChildProcessService,
  EnvService,
  type IBuildOutcome,
  type IBuildRequest,
  type IStainlexCore,
  MissingOutputPathException,
} from '@stainlex/core';
import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  FailOnThreshold,
  PipelineStoppedException,
} from '@stainlex/diagnostics';
import { afterAll, describe, expect, it } from 'vitest';

import { ExitCode } from '../enums/exit-code.enum.js';
import type { IHostProcess } from '../interfaces/i-host-process.js';
import { CliProgramService } from './cli-program.service.js';
import { DiagnosticsReporterService } from './diagnostics-reporter.service.js';
import { ExitCodeService } from './exit-code.service.js';

/**
 * A child that starts a long-running grandchild, records the grandchild's PID in the file named by
 * its first argument, ignores SIGTERM and runs forever.
 */
const parentOfGrandchildScript = [
  "const { spawn } = require('node:child_process');",
  "const { writeFileSync } = require('node:fs');",
  "const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });",
  'writeFileSync(process.argv[1], String(grandchild.pid));',
  "process.on('SIGTERM', () => {});",
  'setInterval(() => {}, 1000);',
].join('\n');

const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-cli-'));

afterAll(() => {
  rmSync(temporaryRoot, { recursive: true, force: true });
});

/**
 * Says whether a process is still running.
 *
 * @param pid - the process.
 * @returns `false` once it has gone.
 */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Waits up to 15 s for a condition.
 *
 * @param condition - what to wait for.
 * @returns whether it held in time.
 */
async function waitFor(condition: () => boolean): Promise<boolean> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (condition()) {
      return true;
    }
    await delay(100);
  }
  return condition();
}

/**
 * A stand-in for a build whose check command hangs, the way Jest can: it runs the
 * grandchild-starting child through the given service and reports the target as failed once that
 * child has been killed.
 *
 * @param childProcessService - the service the fake pipeline runs its child through.
 * @param pidFile - where the child records its grandchild's PID.
 * @returns a failing outcome, once the child has ended.
 */
async function runHangingCheck(
  childProcessService: ChildProcessService,
  pidFile: string,
): Promise<IBuildOutcome> {
  await childProcessService.run({
    command: process.execPath,
    args: ['-e', parentOfGrandchildScript, pidFile],
    cwd: temporaryRoot,
    environment: {},
    timeoutMs: 120_000,
    outputLimitChars: 1_000,
  });
  return { ...passingOutcome, failedTargets: ['typescript'], isFailing: true };
}

/** The Node process as the CLI sees it, minus the real exit: exit codes are recorded instead. */
class FakeHostProcess extends EventEmitter implements IHostProcess {
  readonly exitCodes: number[] = [];

  exit(code: number): void {
    this.exitCodes.push(code);
  }
}

/** A reporter that keeps what it would print, so a spec can read it. */
class CapturingReporter extends DiagnosticsReporterService {
  stdout = '';

  stderr = '';

  constructor() {
    super(createDiagnosticsModule().diagnosticJsonService);
  }

  override writeOut(text: string): void {
    this.stdout += text;
  }

  override writeErr(text: string): void {
    this.stderr += text;
  }
}

/** One CLI run: its exit code, what it printed, and what the pipeline was asked. */
interface ICliRunResult {
  exitCode: ExitCode;
  reporter: CapturingReporter;
  requests: IBuildRequest[];
}

const passingOutcome: IBuildOutcome = {
  diagnostics: [],
  writtenTargets: [],
  failedTargets: [],
  error: null,
  isFailing: false,
};

/**
 * Runs one command line against a fake pipeline.
 *
 * @param args - the arguments after `stainlex`.
 * @param runPipeline - what both `build` and `lint` do.
 * @returns the exit code, what was printed and the requests the pipeline received.
 */
async function runCli(
  args: readonly string[],
  runPipeline: (request: IBuildRequest) => Promise<IBuildOutcome> = () =>
    Promise.resolve(passingOutcome),
): Promise<ICliRunResult> {
  const requests: IBuildRequest[] = [];
  const recordAndRun = (request: IBuildRequest): Promise<IBuildOutcome> => {
    requests.push(request);
    return runPipeline(request);
  };
  const stainlexCore: IStainlexCore = {
    version: '9.9.9',
    build: recordAndRun,
    lint: recordAndRun,
    stop: () => Promise.resolve(),
    kill: () => undefined,
  };
  const reporter = new CapturingReporter();
  const exitCode = await new CliProgramService(
    () => stainlexCore,
    reporter,
    new ExitCodeService(),
    new FakeHostProcess(),
  ).run(['node', 'stainlex', ...args], '/work');
  return { exitCode, reporter, requests };
}

describe('CliProgramService', () => {
  it('passes the global flags, before or after the command, to the pipeline', async () => {
    const { exitCode, requests } = await runCli([
      '--spec',
      'a.yml',
      'build',
      '--config',
      'c.yml',
      '--fail-on',
      'warning',
    ]);

    expect(exitCode).toBe(ExitCode.success);
    expect(requests).toEqual([
      {
        startDirectory: '/work',
        configOverride: 'c.yml',
        specOverrides: ['a.yml'],
        isVerbose: false,
        allowRemoteRefs: false,
        failOn: FailOnThreshold.warning,
      },
    ]);
  });

  it('exits 1 when the outcome is failing, and prints the diagnostics as JSON', async () => {
    const failingOutcome: IBuildOutcome = {
      diagnostics: [
        {
          code: 'Config/SchemaViolation',
          severity: DiagnosticSeverity.error,
          message: 'bad',
          location: { spec: null, config: null },
          target: null,
          fix: null,
        },
      ],
      writtenTargets: [],
      failedTargets: [],
      error: null,
      isFailing: true,
    };

    const { exitCode, reporter } = await runCli(['lint', '--format', 'json'], () =>
      Promise.resolve(failingOutcome),
    );

    expect(exitCode).toBe(ExitCode.failed);
    expect(reporter.stdout).toContain('"code": "Config/SchemaViolation"');
    expect(reporter.stdout).toContain('"error": null');
    expect(reporter.stderr).toBe('');
  });

  it.each([
    [['lint', '--fail-on', 'loud']],
    [['lint', '--format', 'yaml']],
    [['frobnicate']],
    [[]],
  ])('exits 2 on invalid usage: %j', async (args) => {
    const { exitCode, requests } = await runCli(args);

    expect(exitCode).toBe(ExitCode.usage);
    expect(requests).toEqual([]);
  });

  it('answers a later-phase command with "lands in phase N" and exit 2', async () => {
    const { exitCode, reporter } = await runCli(['diff', 'main', '--breaking']);

    expect(exitCode).toBe(ExitCode.usage);
    expect(reporter.stderr).toBe('error: stainlex diff lands in phase 2 (F41).\n');
  });

  it('prints the version and exits 0', async () => {
    const { exitCode, reporter } = await runCli(['--version']);

    expect(exitCode).toBe(ExitCode.success);
    expect(reporter.stdout).toBe('9.9.9\n');
  });

  it("exits with a DomainException's own code", async () => {
    const stop = new PipelineStoppedException({
      code: 'OpenAPISpecFatalError',
      severity: DiagnosticSeverity.fatal,
      message: 'gone',
      location: { spec: null, config: null },
      target: null,
      fix: null,
    });

    const { exitCode, reporter } = await runCli(['build'], () => Promise.reject(stop));

    expect(exitCode).toBe(ExitCode.failed);
    expect(reporter.stderr).toContain('gone');
  });

  it('exits 3 on an internal fault, with the stack only under --debug', async () => {
    const fault = (): Promise<IBuildOutcome> => Promise.reject(new TypeError('a stainlex bug'));

    const plain = await runCli(['build'], fault);
    const debug = await runCli(['build', '--debug'], fault);

    expect(plain.exitCode).toBe(ExitCode.internal);
    expect(plain.reporter.stderr).toContain('internal error: a stainlex bug');
    expect(plain.reporter.stderr).not.toContain('cli-program.service.spec');
    expect(debug.exitCode).toBe(ExitCode.internal);
    expect(debug.reporter.stderr).toContain('cli-program.service.spec');
  });

  it("prints the collected diagnostics with a deliberate failure and exits with the failure's code", async () => {
    const outcome: IBuildOutcome = {
      diagnostics: [
        {
          code: 'Config/UndocumentedKey',
          severity: DiagnosticSeverity.warning,
          message: 'client_setings is not a documented Stainless config key.',
          location: { spec: null, config: null },
          target: null,
          fix: null,
        },
      ],
      writtenTargets: [],
      failedTargets: [],
      error: new MissingOutputPathException('typescript'),
      isFailing: true,
    };

    const json = await runCli(['build', '--format', 'json'], () => Promise.resolve(outcome));
    const pretty = await runCli(['build'], () => Promise.resolve(outcome));

    expect(json.exitCode).toBe(ExitCode.usage);
    expect(json.reporter.stderr).toBe('');
    const report: unknown = JSON.parse(json.reporter.stdout);
    expect(report).toEqual({
      diagnostics: [expect.objectContaining({ code: 'Config/UndocumentedKey' })],
      writtenTargets: [],
      failedTargets: [],
      error: {
        code: 'missingOutputPath',
        message: expect.stringContaining('targets.typescript.output_path') as unknown,
        exitCode: 2,
      },
    });
    expect(pretty.exitCode).toBe(ExitCode.usage);
    expect(pretty.reporter.stdout).toContain('Config/UndocumentedKey');
    expect(pretty.reporter.stderr).toContain('error: The typescript target has no output path.');
  });

  it('says a target whose checks failed was not written, and exits 1', async () => {
    const outcome: IBuildOutcome = {
      ...passingOutcome,
      failedTargets: ['typescript'],
      isFailing: true,
    };

    const { exitCode, reporter } = await runCli(['build', '--fail-on', 'never'], () =>
      Promise.resolve(outcome),
    );

    expect(exitCode).toBe(ExitCode.failed);
    expect(reporter.stdout).toContain(
      'Did not write typescript: its lint or test step failed, so its output path is unchanged.',
    );
  });

  it('exits 3 when the pipeline itself cannot be created', async () => {
    const reporter = new CapturingReporter();
    const failingFactory = (): IStainlexCore => {
      throw new TypeError('cannot read package.json');
    };

    const exitCode = await new CliProgramService(
      failingFactory,
      reporter,
      new ExitCodeService(),
      new FakeHostProcess(),
    ).run(['node', 'stainlex', 'build'], '/work');

    expect(exitCode).toBe(ExitCode.internal);
    expect(reporter.stderr).toContain('internal error: cannot read package.json');
  });

  it.each([
    ['SIGTERM', ExitCode.terminated],
    ['SIGINT', ExitCode.interrupted],
  ] as const)(
    'on %s, kills the check commands it started with their whole tree, then exits %i',
    { timeout: 60_000 },
    async (signal, expectedExitCode) => {
      const hostProcess = new FakeHostProcess();
      const childProcessService = new ChildProcessService(new EnvService(), 1_000);
      const pidFile = join(temporaryRoot, `grandchild-${signal}.pid`);
      // A stand-in for a check command such as Jest: it starts a worker that runs forever, and
      // ignores SIGTERM itself, so only the tree kill can end it.
      const hangingBuild = (): Promise<IBuildOutcome> =>
        runHangingCheck(childProcessService, pidFile);
      const stainlexCore: IStainlexCore = {
        version: '9.9.9',
        build: hangingBuild,
        lint: hangingBuild,
        stop: () => childProcessService.stopAll(),
        kill: () => {
          childProcessService.killAllNow();
        },
      };

      const running = new CliProgramService(
        () => stainlexCore,
        new CapturingReporter(),
        new ExitCodeService(),
        hostProcess,
      ).run(['node', 'stainlex', 'build'], temporaryRoot);
      expect(await waitFor(() => existsSync(pidFile))).toBe(true);
      const grandchildPid = Number(readFileSync(pidFile, 'utf8'));
      expect(isRunning(grandchildPid)).toBe(true);
      hostProcess.emit(signal);

      expect(await running).toBe(expectedExitCode);
      expect(await waitFor(() => !isRunning(grandchildPid))).toBe(true);
      expect(hostProcess.exitCodes).toEqual([]);
      expect(hostProcess.listenerCount('SIGINT') + hostProcess.listenerCount('SIGTERM')).toBe(0);
    },
  );

  it(
    'on a repeat signal during the graceful stop, kills every child tree and the mock server at once, then exits',
    { timeout: 60_000 },
    async () => {
      const hostProcess = new FakeHostProcess();
      // A grace far longer than the test, so only the repeat signal's kill can end the child.
      const childProcessService = new ChildProcessService(new EnvService(), 600_000);
      const pidFile = join(temporaryRoot, 'grandchild-repeat.pid');
      // A stand-in for Prism: a server process outside the child-process registry.
      const mockServerStandIn = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
        stdio: 'ignore',
      });
      const hangingBuild = (): Promise<IBuildOutcome> =>
        runHangingCheck(childProcessService, pidFile);
      const stainlexCore: IStainlexCore = {
        version: '9.9.9',
        build: hangingBuild,
        lint: hangingBuild,
        stop: () => childProcessService.stopAll(),
        kill: () => {
          childProcessService.killAllNow();
          mockServerStandIn.kill('SIGKILL');
        },
      };

      const running = new CliProgramService(
        () => stainlexCore,
        new CapturingReporter(),
        new ExitCodeService(),
        hostProcess,
      ).run(['node', 'stainlex', 'build'], temporaryRoot);
      expect(await waitFor(() => existsSync(pidFile))).toBe(true);
      const grandchildPid = Number(readFileSync(pidFile, 'utf8'));
      const mockServerPid = mockServerStandIn.pid ?? 0;
      expect(isRunning(grandchildPid) && isRunning(mockServerPid)).toBe(true);

      hostProcess.emit('SIGTERM');
      hostProcess.emit('SIGTERM');

      expect(hostProcess.exitCodes).toEqual([ExitCode.terminated]);
      expect(await waitFor(() => !isRunning(grandchildPid))).toBe(true);
      expect(await waitFor(() => !isRunning(mockServerPid))).toBe(true);
      expect(await running).toBe(ExitCode.terminated);
      expect(hostProcess.listenerCount('SIGINT') + hostProcess.listenerCount('SIGTERM')).toBe(0);
    },
  );
});
