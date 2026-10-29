import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  DiagnosticCollector,
  DiagnosticSeverity,
  diagnosticCatalogue,
} from '@stainlex/diagnostics';
import { createTypescriptModule } from '@stainlex/target-typescript';
import {
  type ITargetWriter,
  TargetCheckStep,
  TargetWriterRegistryService,
} from '@stainlex/writer-kit';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { CheckCommandUnavailableException } from '../exceptions/check-command-unavailable.exception.js';
import { CheckCommandRunnerService } from './check-command-runner.service.js';
import { EnvService } from './env.service.js';

/** tsc and Jest each start a toolchain, which takes a few seconds on a cold machine. */
const toolchainTimeoutMs = 60_000;

describe('CheckCommandRunnerService', () => {
  const { typeScriptWriter } = createTypescriptModule();
  const runner = new CheckCommandRunnerService(
    new TargetWriterRegistryService([typeScriptWriter]),
    new EnvService(),
  );
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-check-runner-'));
  let outputPath: string;
  let collector: DiagnosticCollector;
  let counter = 0;

  beforeEach(() => {
    counter += 1;
    // The name has spaces, to prove no shell word-splitting is involved.
    outputPath = join(temporaryRoot, `sdk output ${counter}`);
    mkdirSync(outputPath);
    collector = new DiagnosticCollector(diagnosticCatalogue);
  });

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /**
   * Writes a minimal TypeScript project, one source file, for the lint step to check.
   */
  function writeTypeScriptProject(source: string): void {
    writeFileSync(
      join(outputPath, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { strict: true, noEmit: true, types: [] },
        include: ['*.ts'],
      }),
    );
    writeFileSync(join(outputPath, 'sample.ts'), source);
  }

  /**
   * Writes a minimal Jest project with one plain JavaScript test, so the failure is the test's own
   * and not a missing preset.
   */
  function writeJestProject(testBody: string): void {
    writeFileSync(
      join(outputPath, 'jest.config.js'),
      "module.exports = { testEnvironment: 'node' };\n",
    );
    writeFileSync(
      join(outputPath, 'sample.test.js'),
      `test('the account balance adds up', () => {\n${testBody}\n});\n`,
    );
  }

  it(
    'returns true and adds nothing when the lint step passes',
    { timeout: toolchainTimeoutMs },
    async () => {
      writeTypeScriptProject('export const total: number = 1;\n');

      const passed = await runner.run(
        { target: 'typescript', step: TargetCheckStep.lint, outputPath, environment: {} },
        collector,
      );

      expect(passed).toBe(true);
      expect(collector.list()).toEqual([]);
    },
  );

  it(
    'a failing lint step adds LinterCommandError naming typescript and the compiler output',
    { timeout: toolchainTimeoutMs },
    async () => {
      writeTypeScriptProject("export const total: number = 'text';\n");

      const passed = await runner.run(
        { target: 'typescript', step: TargetCheckStep.lint, outputPath, environment: {} },
        collector,
      );

      expect(passed).toBe(false);
      expect(collector.list()).toEqual([
        expect.objectContaining({
          code: 'LinterCommandError',
          severity: DiagnosticSeverity.error,
          target: 'typescript',
          message: expect.stringMatching(/typescript.*lint[\s\S]*TS2322/) as string,
        }),
      ]);
    },
  );

  it(
    'returns true and adds nothing when the test step passes',
    { timeout: toolchainTimeoutMs },
    async () => {
      writeJestProject('expect(1 + 1).toBe(2);');

      const passed = await runner.run(
        { target: 'typescript', step: TargetCheckStep.test, outputPath, environment: {} },
        collector,
      );

      expect(passed).toBe(true);
      expect(collector.list()).toEqual([]);
    },
  );

  it(
    'a failing test step adds TestCommandError naming typescript',
    { timeout: toolchainTimeoutMs },
    async () => {
      writeJestProject('expect(1 + 1).toBe(3);');

      const passed = await runner.run(
        { target: 'typescript', step: TargetCheckStep.test, outputPath, environment: {} },
        collector,
      );

      expect(passed).toBe(false);
      expect(collector.list()).toEqual([
        expect.objectContaining({
          code: 'TestCommandError',
          severity: DiagnosticSeverity.error,
          target: 'typescript',
          message: expect.stringContaining('the account balance adds up') as string,
        }),
      ]);
      expect(collector.list()[0]?.message).toContain('typescript');
    },
  );

  it(
    "passes the request's environment variables to the command",
    { timeout: toolchainTimeoutMs },
    async () => {
      writeJestProject("expect(process.env['TEST_API_BASE_URL']).toBe('http://127.0.0.1:4999');");

      const passed = await runner.run(
        {
          target: 'typescript',
          step: TargetCheckStep.test,
          outputPath,
          environment: { TEST_API_BASE_URL: 'http://127.0.0.1:4999' },
        },
        collector,
      );

      expect(collector.list()).toEqual([]);
      expect(passed).toBe(true);
    },
  );

  it('reports an output directory that does not exist as a failed step', async () => {
    const passed = await runner.run(
      {
        target: 'typescript',
        step: TargetCheckStep.lint,
        outputPath: join(outputPath, 'missing'),
        environment: {},
      },
      collector,
    );

    expect(passed).toBe(false);
    expect(collector.list().map((diagnostic) => diagnostic.code)).toEqual(['LinterCommandError']);
  });

  it(
    'keeps only the tail of very long output in the message',
    { timeout: toolchainTimeoutMs },
    async () => {
      const noisyWriter: ITargetWriter = {
        ...typeScriptWriter,
        target: 'noisy',
        checkCommands: [
          {
            step: TargetCheckStep.test,
            command: 'typescript/bin/tsc',
            args: ['--noEmit', '-p', 'tsconfig.json'],
          },
        ],
        write: typeScriptWriter.write.bind(typeScriptWriter),
      };
      const noisyRunner = new CheckCommandRunnerService(
        new TargetWriterRegistryService([noisyWriter]),
        new EnvService(),
      );
      const lines = Array.from(
        { length: 3000 },
        (_, index) => `export const value${index}: number = 'text';`,
      );
      writeTypeScriptProject(`${lines.join('\n')}\n`);

      await noisyRunner.run(
        { target: 'noisy', step: TargetCheckStep.test, outputPath, environment: {} },
        collector,
      );

      const [diagnostic] = collector.list();
      expect(diagnostic?.message.length).toBeLessThan(5000);
      expect(diagnostic?.message).toContain('sample.ts(3000,');
    },
  );

  it('is an internal fault, not a finding, when no writer is registered for the target', async () => {
    await expect(
      runner.run(
        { target: 'python', step: TargetCheckStep.lint, outputPath, environment: {} },
        collector,
      ),
    ).rejects.toBeInstanceOf(CheckCommandUnavailableException);
  });

  it('returns true when the target declares no command for the step', async () => {
    const lintOnlyWriter: ITargetWriter = {
      ...typeScriptWriter,
      target: 'lint-only',
      checkCommands: typeScriptWriter.checkCommands.filter(
        (command) => command.step === TargetCheckStep.lint,
      ),
      write: typeScriptWriter.write.bind(typeScriptWriter),
    };
    const lintOnlyRunner = new CheckCommandRunnerService(
      new TargetWriterRegistryService([lintOnlyWriter]),
      new EnvService(),
    );

    const passed = await lintOnlyRunner.run(
      { target: 'lint-only', step: TargetCheckStep.test, outputPath, environment: {} },
      collector,
    );

    expect(passed).toBe(true);
    expect(collector.list()).toEqual([]);
  });

  it('is an internal fault when the declared command is not installed in stainlex', async () => {
    const strangeWriter: ITargetWriter = {
      ...typeScriptWriter,
      target: 'strange',
      checkCommands: [{ step: TargetCheckStep.lint, command: 'no-such-package/bin/run', args: [] }],
      write: typeScriptWriter.write.bind(typeScriptWriter),
    };
    const strangeRunner = new CheckCommandRunnerService(
      new TargetWriterRegistryService([strangeWriter]),
      new EnvService(),
    );

    await expect(
      strangeRunner.run(
        { target: 'strange', step: TargetCheckStep.lint, outputPath, environment: {} },
        collector,
      ),
    ).rejects.toBeInstanceOf(CheckCommandUnavailableException);
  });
});
