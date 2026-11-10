import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createArtefactsModule } from '@stainlex/artefacts';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { SpecPointerService } from '@stainlex/openapi';
import { ModelNamingService } from '@stainlex/sdk-model';
import { createTypescriptModule } from '@stainlex/target-typescript';
import { TargetWriterRegistryService } from '@stainlex/writer-kit';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ReadmeBlockCheckOutputException } from '../exceptions/readme-block-check-output.exception.js';
import type { IChildProcessOutcome } from '../interfaces/i-child-process-outcome.js';
import type { IChildProcessRequest } from '../interfaces/i-child-process-request.js';
import { buildAcmeSdkModel } from './acme-model.spec-support.js';
import { CheckCommandRunnerService } from './check-command-runner.service.js';
import { ChildProcessService } from './child-process.service.js';
import { EnvService } from './env.service.js';
import { ToolchainService } from './toolchain.service.js';
import { ReadmeBlockCheckService } from './readme-block-check.service.js';

const model = await buildAcmeSdkModel();

/** Two snippets that assume `client` (two preamble lines each) and one self-contained block. */
const readme = [
  '# Acme TypeScript API Library', // 1
  '## Usage', // 2
  '```ts', // 3
  "import Acme from 'acme';", // 4
  'const client = new Acme();', // 5
  '```', // 6
  '### Retries', // 7
  '```ts', // 8
  "await client.accounts.retrieve('a1');", // 9
  'await client.accounts.nope();', // 10
  '```', // 11
  '### Timeouts', // 12
  '```ts', // 13
  'await client.accounts.gone();', // 14
  '```', // 15
  '',
].join('\n');

/**
 * Says how a fake tsc run ended.
 *
 * @param exitCode - its exit code.
 * @param output - what it printed.
 * @param isOutputCut - whether the output lost its start to the limit.
 */
function tscOutcome(exitCode: number, output: string, isOutputCut = false): IChildProcessOutcome {
  return {
    exitCode,
    signal: null,
    timedOut: false,
    spawnError: null,
    stdout: output,
    stderr: '',
    output,
    outputHead: output,
    outputChars: output.length,
    isOutputCut,
  };
}

describe('ReadmeBlockCheckService (F34, Gate TS-6, OD-61)', () => {
  const { typeScriptWriter, typeScriptNamingService } = createTypescriptModule(
    new ModelNamingService(),
  );
  const childProcessService = new ChildProcessService(new EnvService(), 1_000);
  const toolchainService = new ToolchainService(new EnvService());
  const checkCommandRunnerService = new CheckCommandRunnerService(
    new TargetWriterRegistryService([typeScriptWriter]),
    childProcessService,
    toolchainService,
    1_000,
  );
  const service = new ReadmeBlockCheckService(
    createArtefactsModule(
      typeScriptWriter.languageProfile,
      typeScriptNamingService,
      new SpecPointerService(),
    ).readmeBlockUnitService,
    childProcessService,
    checkCommandRunnerService,
    1_000,
  );
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-readme-check-'));
  let workingDirectory = '';
  let collector: DiagnosticCollector;
  let requests: IChildProcessRequest[] = [];

  beforeEach(() => {
    workingDirectory = mkdtempSync(join(temporaryRoot, 'check-'));
    collector = new DiagnosticCollector(diagnosticCatalogue);
    requests = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /**
   * Makes the one tsc run end as given, and records its request in `requests`.
   *
   * @param outcome - how it ends.
   */
  function fakeTsc(outcome: IChildProcessOutcome): void {
    vi.spyOn(childProcessService, 'run').mockImplementation((request) => {
      requests.push(request);
      return Promise.resolve(outcome);
    });
  }

  /** Runs the check over the README above. */
  async function check(): Promise<void> {
    await service.check(
      { target: 'typescript', model, readmeContent: readme, workingDirectory },
      collector,
    );
  }

  it('writes one unit per block into readme/ and runs one tsc over them all, with the README tsconfig', async () => {
    fakeTsc(tscOutcome(0, ''));

    await check();

    expect(requests).toHaveLength(1);
    expect(requests[0]?.cwd).toBe(workingDirectory);
    expect(requests[0]?.args.slice(1)).toEqual([
      '--noEmit',
      '--pretty',
      'false',
      '-p',
      'tsconfig.readme.json',
    ]);
    expect(requests[0]?.args[0]).toMatch(/typescript[\\/]bin[\\/]tsc$/);
    expect(existsSync(join(workingDirectory, 'readme', '3.ts'))).toBe(true);
    expect(readFileSync(join(workingDirectory, 'readme', '2.ts'), 'utf8')).toContain(
      'declare const client: Acme;',
    );
    expect(collector.list()).toEqual([]);
  });

  it('raises one ReadmeExample/TypeCheckFailed per failing block, at its README line, with multi-line messages joined', async () => {
    fakeTsc(
      tscOutcome(
        2,
        [
          "readme/2.ts(4,23): error TS2339: Property 'nope' does not exist on type 'Accounts'.",
          "readme/3.ts(3,23): error TS2339: Property 'gone' does not exist on type 'Accounts'.",
          "readme/2.ts(3,32): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.",
          "  Type 'string' is not assignable to type 'number'.",
          '',
        ].join('\r\n'),
      ),
    );

    await check();

    const failures = collector.list();
    expect(failures.map(({ code, severity, target }) => ({ code, severity, target }))).toEqual([
      { code: 'ReadmeExample/TypeCheckFailed', severity: 'error', target: 'typescript' },
      { code: 'ReadmeExample/TypeCheckFailed', severity: 'error', target: 'typescript' },
    ]);
    expect(failures[0]?.location).toEqual({ spec: null, config: null });
    expect(failures[0]?.message).toBe(
      "README block 2 (Retries) does not type-check: README.md:10:23 TS2339 Property 'nope' does not exist on type 'Accounts'.; README.md:9:32 TS2345 Argument of type 'string' is not assignable to parameter of type 'number'. Type 'string' is not assignable to type 'number'.",
    );
    expect(failures[1]?.message).toBe(
      "README block 3 (Timeouts) does not type-check: README.md:14:23 TS2339 Property 'gone' does not exist on type 'Accounts'.",
    );
    expect(failures[0]?.fix).not.toBeNull();
  });

  it('names the first three errors of a block and counts the rest', async () => {
    const errorLine = "readme/2.ts(3,1): error TS2304: Cannot find name 'x'.";
    fakeTsc(tscOutcome(2, Array.from({ length: 5 }, () => errorLine).join('\n')));

    await check();

    expect(collector.list()[0]?.message).toMatch(/TS2304.*TS2304.*TS2304[^]*, and 2 more\.$/);
  });

  it('drops the cut first line of output that outgrew the limit', async () => {
    fakeTsc(
      tscOutcome(
        2,
        "pe 'Accounts'.\nreadme/3.ts(3,23): error TS2339: Property 'gone' does not exist on type 'Accounts'.",
        true,
      ),
    );

    await check();

    expect(collector.list().map(({ message }) => message)).toEqual([
      expect.stringContaining('README block 3 (Timeouts)'),
    ]);
  });

  it('throws on a failing run whose output names no README unit: an internal fault, never a dropped finding', async () => {
    fakeTsc(
      tscOutcome(1, "error TS5058: The specified path does not exist: 'tsconfig.readme.json'."),
    );

    await expect(check()).rejects.toThrow(ReadmeBlockCheckOutputException);
  });

  it('throws on a timed-out run, and on one that could not start, rather than dropping a finding', async () => {
    fakeTsc({ ...tscOutcome(0, ''), exitCode: null, timedOut: true });
    await expect(check()).rejects.toThrow(/timed out after 1000 ms/);

    vi.restoreAllMocks();
    fakeTsc({ ...tscOutcome(0, ''), exitCode: null, spawnError: 'spawn EACCES' });
    await expect(check()).rejects.toThrow(ReadmeBlockCheckOutputException);
    await expect(check()).rejects.toThrow(/spawn EACCES/);
  });

  it('runs nothing for a README with no TypeScript block', async () => {
    fakeTsc(tscOutcome(0, ''));

    await service.check(
      { target: 'typescript', model, readmeContent: '# Acme\n', workingDirectory },
      collector,
    );

    expect(requests).toEqual([]);
  });
});
