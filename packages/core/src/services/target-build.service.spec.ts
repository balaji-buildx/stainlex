import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FailOnThreshold } from '@stainlex/diagnostics';
import { afterAll, describe, expect, it } from 'vitest';

import { createStainlexCore } from '../core.module.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import { replaceOnce } from '../../../../test/support/replace-once.mjs';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/**
 * No silent gaps (design §3C): the SDK-model-stage findings `lint` and `build` both raise, through
 * the real composition root. A target with an unwritable shape is never written, so none of these
 * runs reaches a target's lint or test step.
 */
describe('TargetBuildService through createStainlexCore (design §3C)', () => {
  const core = createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  });
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-target-build-'));
  let counter = 0;

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /**
   * Copies the acme fixture and applies an edit to one of its files.
   *
   * @returns a request for the copy.
   */
  function prepareFixture(file: string, edit: (text: string) => string): IBuildRequest {
    counter += 1;
    const directory = join(temporaryRoot, `run-${counter}`);
    cpSync(fixtureDirectory, directory, { recursive: true });
    const path = join(directory, file);
    writeFileSync(path, edit(readFileSync(path, 'utf8')));
    return {
      startDirectory: directory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: FailOnThreshold.error,
    };
  }

  /** Where the fixture's workspace file sends the TypeScript output. */
  function outputPathOf(request: IBuildRequest): string {
    return join(request.startDirectory, 'out/typescript');
  }

  it('lint and build report the same Unsupported/NotYetWritten for a two-path-parameter method, located at its operation', async () => {
    const request = prepareFixture('stainless.yml', (text) =>
      replaceOnce(
        text,
        '      create: post /accounts\n',
        '      create: post /accounts\n      card: get /accounts/{account_id}/cards/{card_id}\n',
      ),
    );
    const specPath = join(request.startDirectory, 'openapi.yml');
    const cardPath = [
      '  /accounts/{account_id}/cards/{card_id}:',
      '    get:',
      '      parameters:',
      '        - { name: account_id, in: path, required: true, schema: { type: string } }',
      '        - { name: card_id, in: path, required: true, schema: { type: string } }',
      "      responses: { '200': { description: The card. } }",
      '',
    ].join('\n');
    writeFileSync(
      specPath,
      replaceOnce(
        readFileSync(specPath, 'utf8'),
        '  /internal/health:\n',
        `${cardPath}  /internal/health:\n`,
      ),
    );

    const lintOutcome = await core.lint(request);
    const buildOutcome = await core.build(request);

    const lintGaps = lintOutcome.diagnostics.filter(
      ({ code }) => code === 'Unsupported/NotYetWritten',
    );
    expect(lintGaps).toHaveLength(1);
    expect(lintGaps[0]).toMatchObject({
      severity: 'error',
      target: 'typescript',
      location: {
        spec: { jsonPointer: '/paths/~1accounts~1{account_id}~1cards~1{card_id}/get' },
      },
    });
    expect(lintGaps[0]?.message).toContain('method accounts.card');
    expect(
      buildOutcome.diagnostics.filter(({ code }) => code === 'Unsupported/NotYetWritten'),
    ).toEqual(lintGaps);
    expect(lintOutcome.isFailing).toBe(true);
    expect(buildOutcome).toMatchObject({
      error: null,
      writtenTargets: [],
      failedTargets: ['typescript'],
      isFailing: true,
    });
    expect(existsSync(outputPathOf(request))).toBe(false);
  });

  it('an unknown README example param is ReadmeExample/UnknownProperty at lint', async () => {
    const request = prepareFixture('stainless.yml', (text) =>
      replaceOnce(text, 'params: { name: Jane }', 'params: { name: Jane, nick: J }'),
    );

    const outcome = await core.lint(request);

    expect(
      outcome.diagnostics.find(({ code }) => code === 'ReadmeExample/UnknownProperty'),
    ).toMatchObject({
      severity: 'note',
      location: { spec: null, config: { keyPath: 'readme.example_requests.default.params.nick' } },
    });
    expect(outcome.isFailing).toBe(false);
  });

  it('asks only generated targets: a skipped typescript raises no Unsupported/NotYetWritten', async () => {
    const request = prepareFixture('stainless.yml', (text) =>
      replaceOnce(
        replaceOnce(
          text,
          '      create: post /accounts\n',
          '      create: post /accounts\n      card: get /x/{a}/{b}\n',
        ),
        'typescript: { package_name: acme }',
        'typescript: { package_name: acme, skip: true }',
      ),
    );
    const specPath = join(request.startDirectory, 'openapi.yml');
    const twoPathParameters = [
      '  /x/{a}/{b}:',
      '    get:',
      '      parameters:',
      '        - { name: a, in: path, required: true, schema: { type: string } }',
      '        - { name: b, in: path, required: true, schema: { type: string } }',
      "      responses: { '200': { description: OK } }",
      '',
    ].join('\n');
    writeFileSync(
      specPath,
      replaceOnce(
        readFileSync(specPath, 'utf8'),
        '  /internal/health:\n',
        `${twoPathParameters}  /internal/health:\n`,
      ),
    );

    const outcome = await core.lint(request);

    expect(outcome.diagnostics.map(({ code }) => code)).not.toContain('Unsupported/NotYetWritten');
  });

  it('locates a shape only the config makes at the key that makes it (m2)', async () => {
    const request = prepareFixture('stainless.yml', (text) =>
      replaceOnce(text, '  accounts:\n', '  accounts:\n    custom: true\n'),
    );

    const outcome = await core.lint(request);

    expect(
      outcome.diagnostics.find(({ code }) => code === 'Unsupported/NotYetWritten')?.location,
    ).toMatchObject({ spec: null, config: { keyPath: 'resources.accounts.custom' } });
  });
});
