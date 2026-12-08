import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  ToolchainKind,
} from '@stainlex/writer-kit';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IDriverRunRequest } from '@stainlex/conformance';
import { afterAll, describe, expect, it } from 'vitest';

import { ChildProcessDriverRunner } from './child-process.driver-runner.js';
import { ChildProcessService } from './child-process.service.js';
import { EnvService } from './env.service.js';

/**
 * A driver that writes, to the report path (its last argument), every argument after the script
 * and the input it read from the input path (the one before).
 */
const reportingDriverScript = [
  "const { readFileSync, writeFileSync } = require('node:fs');",
  'const args = process.argv.slice(2);',
  'const [inputPath, reportPath] = args.slice(-2);',
  "const input = JSON.parse(readFileSync(inputPath, 'utf8'));",
  'writeFileSync(reportPath, JSON.stringify({ args, serverOrigin: input.serverOrigin }));',
].join('\n');

/**
 * A driver that writes, to the report path (its last argument), the two variables it was given:
 * `STAINLEX_PROBE`, from its run command's `env`, and `STAINLEX_SCENARIO`, from both.
 */
const echoingDriverScript = [
  "const { writeFileSync } = require('node:fs');",
  'const { STAINLEX_PROBE, STAINLEX_SCENARIO } = process.env;',
  'writeFileSync(process.argv.at(-1), JSON.stringify({ STAINLEX_PROBE, STAINLEX_SCENARIO }));',
].join('\n');

/** A driver that prints and exits non-zero without writing a report. */
const silentDriverScript = "process.stdout.write('no report from me'); process.exit(3);";

describe('ChildProcessDriverRunner', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-driver-runner-'));
  const runner = new ChildProcessDriverRunner(new ChildProcessService(new EnvService(), 1_000));

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  /**
   * Writes a driver script into a fresh fixture root and builds the request that runs it.
   *
   * @param name - the fixture root's folder name.
   * @param script - the driver's source.
   * @returns the request, with two arguments of its own before the runner's two paths.
   */
  function prepareRun(name: string, script: string): IDriverRunRequest {
    const directory = join(temporaryRoot, name);
    mkdirSync(directory, { recursive: true });
    const scriptPath = join(directory, 'driver.js');
    writeFileSync(scriptPath, script);
    return {
      directory,
      runKey: 'harness--smoke',
      command: {
        command: scriptPath,
        toolchain: ToolchainKind.nodePackage,
        args: ['--first', 'second'],
      },
      input: {
        serverOrigin: 'http://127.0.0.1:1',
        fixtureHostSuffix: '.conformance.invalid',
        clientOptions: {},
        calls: [],
      },
      executable: process.execPath,
      environment: {},
      timeoutMs: 60_000,
    };
  }

  it('the runner writes runs/<key>/input.json, passes both paths after args, and returns report.json or null', async () => {
    const reporting = prepareRun('reporting', reportingDriverScript);
    const silent = prepareRun('silent', silentDriverScript);

    const reported = await runner.run(reporting);
    const unreported = await runner.run(silent);

    const runDirectory = join(reporting.directory, 'runs', 'harness--smoke');
    const inputPath = join(runDirectory, 'input.json');
    expect(JSON.parse(readFileSync(inputPath, 'utf8'))).toEqual(reporting.input);
    expect(reported.exitCode).toBe(0);
    expect(reported.isTimedOut).toBe(false);
    expect(JSON.parse(reported.reportText ?? 'null')).toEqual({
      args: ['--first', 'second', inputPath, join(runDirectory, 'report.json')],
      serverOrigin: 'http://127.0.0.1:1',
    });
    expect(unreported).toEqual({
      reportText: null,
      exitCode: 3,
      isTimedOut: false,
      outputExcerpt: 'no report from me',
    });
    expect(existsSync(join(silent.directory, 'runs', 'harness--smoke', 'input.json'))).toBe(true);
  });

  it('a driver that cannot start is an outcome with no exit code and the error in the excerpt, never a throw', async () => {
    const request = prepareRun('unstartable', reportingDriverScript);
    const stoppingService = new ChildProcessService(new EnvService(), 1_000);
    await stoppingService.stopAll();

    const outcome = await new ChildProcessDriverRunner(stoppingService).run(request);

    expect(outcome.reportText).toBeNull();
    expect(outcome.exitCode).toBeNull();
    expect(outcome.isTimedOut).toBe(false);
    expect(outcome.outputExcerpt).toContain('stainlex is stopping');
  });

  it('the runner spawns the given executable with the driver script', async () => {
    const requests: IChildProcessRequest[] = [];
    class RecordingChildProcessService extends ChildProcessService {
      override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
        requests.push(request);
        return super.run(request);
      }
    }
    const request = prepareRun('other-runtime', reportingDriverScript);
    const executable = join(request.directory, 'no-such-runtime.exe');

    await new ChildProcessDriverRunner(
      new RecordingChildProcessService(new EnvService(), 1_000),
    ).run({ ...request, executable });

    expect(requests).toHaveLength(1);
    expect(requests[0]?.command).toBe(executable);
    expect(requests[0]?.args.slice(0, 3)).toEqual([request.command.command, '--first', 'second']);
  });

  it('the runner puts Deno before the script with scoped permissions, because a bare script has no read access', async () => {
    const requests: IChildProcessRequest[] = [];
    class RecordingChildProcessService extends ChildProcessService {
      override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
        requests.push(request);
        return super.run(request);
      }
    }
    const request = prepareRun('deno-runtime', reportingDriverScript);
    const executable = join(request.directory, 'deno.exe');

    await new ChildProcessDriverRunner(
      new RecordingChildProcessService(new EnvService(), 1_000),
    ).run({ ...request, executable });

    expect(requests[0]?.args.slice(0, 7)).toEqual([
      'run',
      `--allow-read=${request.directory}`,
      `--allow-write=${join(request.directory, 'runs', 'harness--smoke')}`,
      '--allow-net=127.0.0.1:1',
      '--allow-env',
      request.command.command,
      '--first',
    ]);
  });

  it('a built binary is run directly: its arguments, then the two paths, with no script before them', async () => {
    const requests: IChildProcessRequest[] = [];
    class RecordingChildProcessService extends ChildProcessService {
      override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
        requests.push(request);
        return super.run(request);
      }
    }
    const request = prepareRun('built-binary', reportingDriverScript);
    const binary = join(request.directory, 'build', 'driver.exe');

    await new ChildProcessDriverRunner(
      new RecordingChildProcessService(new EnvService(), 1_000),
    ).run({
      ...request,
      executable: binary,
      command: { command: binary, toolchain: ToolchainKind.builtBinary, args: ['--first'] },
    });

    const runDirectory = join(request.directory, 'runs', 'harness--smoke');
    expect(requests[0]?.command).toBe(binary);
    expect(requests[0]?.args).toEqual([
      '--first',
      join(runDirectory, 'input.json'),
      join(runDirectory, 'report.json'),
    ]);
  });

  it("env reaches the command: the run command's variables, under the scenario's own (M5 task 402)", async () => {
    const request = prepareRun('echoing', echoingDriverScript);

    const outcome = await runner.run({
      ...request,
      command: {
        ...request.command,
        env: [
          { name: 'STAINLEX_PROBE', value: 'from the run command' },
          { name: 'STAINLEX_SCENARIO', value: 'from the run command' },
        ],
      },
      environment: { STAINLEX_SCENARIO: 'from the scenario' },
    });

    expect(JSON.parse(outcome.reportText ?? '{}')).toEqual({
      STAINLEX_PROBE: 'from the run command',
      STAINLEX_SCENARIO: 'from the scenario',
    });
  });
});
