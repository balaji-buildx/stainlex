import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createStainlexCore } from '@stainlex/core';
import { Ajv } from 'ajv';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { ExitCode } from '../enums/exit-code.enum.js';
import { CliProgramService } from './cli-program.service.js';
import { CapturingReporter, FakeHostProcess } from './cli-program.spec-support.js';
import { ExitCodeService } from './exit-code.service.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/** A config edit that leaves the acme config with exactly one Warning, `Config/UndocumentedKey`. */
const misspellClientSettings = (text: string): string =>
  text.replace('client_settings:', 'client_setings:');

/** A transform that removes `Account.nickname` from the acme spec. */
const removeNicknameTransform = [
  'openapi:',
  '  transforms:',
  '    - command: remove',
  '      args: { target: "$.components.schemas.Account.properties.nickname" }',
  '',
].join('\n');

/** One CLI run: its exit code and what it printed. */
interface IAcceptanceRun {
  exitCode: ExitCode;
  stdout: string;
  stderr: string;
}

/**
 * F42 and F4 acceptance through the real pipeline: the CLI program over `createStainlexCore`, run on
 * copies of the acme fixture. Only `lint`, `schema` and `spec` run, so no toolchain is needed.
 */
describe('stainlex CLI acceptance', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-cli-acceptance-'));
  let counter = 0;

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /**
   * Copies the acme fixture and applies an edit to its config.
   *
   * @returns the copy's directory.
   */
  function prepareFixture(editConfig: (text: string) => string): string {
    counter += 1;
    const directory = join(temporaryRoot, `run-${counter}`);
    cpSync(fixtureDirectory, directory, { recursive: true });
    const configPath = join(directory, 'stainless.yml');
    writeFileSync(configPath, editConfig(readFileSync(configPath, 'utf8')));
    return directory;
  }

  /**
   * Runs one command line through the real pipeline.
   *
   * @param directory - where it runs.
   * @param args - the arguments after `stainlex`.
   */
  async function runCli(directory: string, args: readonly string[]): Promise<IAcceptanceRun> {
    const reporter = new CapturingReporter();
    const exitCode = await new CliProgramService(
      () =>
        createStainlexCore({ clock: { now: () => new Date(0) }, random: { nextFloat: () => 0.5 } }),
      reporter,
      new ExitCodeService(),
      new FakeHostProcess(),
    ).run(['node', 'stainlex', ...args], directory);
    return { exitCode, stdout: reporter.stdout, stderr: reporter.stderr };
  }

  it('f42-acceptance-3: lint --fail-on warning exits 1 with one warning and 0 with --fail-on error', async () => {
    const directory = prepareFixture(misspellClientSettings);

    const atWarning = await runCli(directory, ['lint', '--fail-on', 'warning']);
    const atError = await runCli(directory, ['lint', '--fail-on', 'error']);

    expect(atWarning.stdout.match(/^warning /gm)).toHaveLength(1);
    expect(atWarning.exitCode).toBe(ExitCode.failed);
    expect(atError.exitCode).toBe(ExitCode.success);
  });

  it('f42-acceptance-5: lint --format json validates against schema --result', async () => {
    const directory = prepareFixture(misspellClientSettings);

    const schema = await runCli(directory, ['schema', '--result']);
    const lint = await runCli(directory, ['lint', '--format', 'json', '--fail-on', 'warning']);

    expect(schema.exitCode).toBe(ExitCode.success);
    const validate = new Ajv({ allErrors: true }).compile(JSON.parse(schema.stdout) as object);
    const report: unknown = JSON.parse(lint.stdout);
    const isValid = validate(report);
    expect(validate.errors ?? []).toEqual([]);
    expect(isValid).toBe(true);
    expect(report).toMatchObject({ schemaVersion: 1, isFailing: true });
  });

  it('f4-acceptance-4 (CLI): two lint --format json runs are byte-identical', async () => {
    const directory = prepareFixture(misspellClientSettings);

    const first = await runCli(directory, ['lint', '--format', 'json']);
    const second = await runCli(directory, ['lint', '--format', 'json']);

    expect(first.stdout).not.toBe('');
    expect(second.stdout).toBe(first.stdout);
  });

  it('every location is relative to the workspace root, POSIX-separated', async () => {
    const directory = prepareFixture(misspellClientSettings);

    const lint = await runCli(directory, ['lint', '--format', 'json']);

    expect(lint.stdout).not.toContain(temporaryRoot.replaceAll('\\', '/'));
    expect(JSON.parse(lint.stdout)).toMatchObject({
      diagnostics: [
        { location: { spec: null, config: { file: 'stainless.yml', line: 4 } } },
        { location: { spec: { file: 'openapi.yml' }, config: null } },
      ],
    });
  });

  it('spec --transformed prints YAML without the removed property', async () => {
    const directory = prepareFixture((text) => `${text}${removeNicknameTransform}`);

    const run = await runCli(directory, ['spec', '--transformed']);

    expect(run.exitCode).toBe(ExitCode.success);
    expect(run.stderr).toBe('');
    const document: unknown = parse(run.stdout);
    expect(document).toMatchObject({ openapi: '3.0.3', info: { title: 'Acme API' } });
    expect(document).toHaveProperty(['components', 'schemas', 'Account', 'properties', 'name']);
    expect(document).not.toHaveProperty([
      'components',
      'schemas',
      'Account',
      'properties',
      'nickname',
    ]);
  });
});
