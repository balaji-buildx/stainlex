import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

/** The acme fixture's `readme` section: leaving it out raises the fixable `Config/DefaultApplied`. */
const readmeSection = [
  'readme:',
  '  example_requests:',
  '    default: { type: request, endpoint: post /accounts, params: { name: Jane } }',
  '',
].join('\n');

/** A Fatal-only code ignored beside a live one: fixable by removing the entry, comments kept. */
const ignoredSection = [
  'diagnostics:',
  '  ignored:',
  '    Endpoint/NotConfigured: true # the health check is internal',
  '    OpenAPISpecFatalError: true',
  '',
].join('\n');

/**
 * `lint --fix` (F42, M5c task 502) through the real composition root, on copies of the acme
 * fixture: a fixable diagnostic is fixed and not reported again, an unfixable one is untouched, and
 * no spec file is edited (F4 OM-4).
 */
describe('fixLint', () => {
  const core = createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  });
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-lint-fix-'));
  let counter = 0;

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  /** Copies the fixture with an edited config; the request lints it at the strictest threshold. */
  function prepare(edit: (text: string) => string): IBuildRequest {
    counter += 1;
    const directory = join(temporaryRoot, `run-${counter}`);
    cpSync(fixtureDirectory, directory, { recursive: true });
    const configPath = join(directory, 'stainless.yml');
    writeFileSync(configPath, edit(readFileSync(configPath, 'utf8')));
    return {
      startDirectory: directory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: FailOnThreshold.note,
      isTestStepSkipped: false,
    };
  }

  /** A file of a prepared copy, as text. */
  function read(request: IBuildRequest, file: string): string {
    return readFileSync(join(request.startDirectory, file), 'utf8');
  }

  it('fixes a fixable diagnostic in the config, and the re-lint no longer reports it', async () => {
    const request = prepare((text) => `# acme\n${replaceOnce(text, readmeSection, '')}`);
    const textBefore = read(request, 'stainless.yml');
    const specBefore = read(request, 'openapi.yml');
    const linted = await core.lint(request);
    expect(linted.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'Config/DefaultApplied',
    );

    const fixed = await core.fixLint(request);

    expect(read(request, 'stainless.yml')).toBe(`${textBefore}readme: {}\n`);
    expect(fixed.diagnostics.map((diagnostic) => diagnostic.code)).not.toContain(
      'Config/DefaultApplied',
    );
    expect(read(request, 'openapi.yml')).toBe(specBefore);
  });

  it('leaves an unfixable diagnostic untouched, in the config and in the report', async () => {
    const request = prepare((text) => text);
    const textBefore = read(request, 'stainless.yml');
    const linted = await core.lint(request);
    const unfixable = linted.diagnostics.filter((diagnostic) => diagnostic.patch === undefined);
    expect(unfixable.map((diagnostic) => diagnostic.code)).toContain('Endpoint/NotConfigured');

    const fixed = await core.fixLint(request);

    expect(read(request, 'stainless.yml')).toBe(textBefore);
    expect(fixed).toEqual(linted);
  });

  it('applies several patches, keeps comments, and reports only what remains', async () => {
    const request = prepare((text) => `${replaceOnce(text, readmeSection, '')}${ignoredSection}`);

    const fixed = await core.fixLint(request);

    const textAfter = read(request, 'stainless.yml');
    expect(textAfter).toContain('# the health check is internal');
    expect(textAfter).not.toContain('OpenAPISpecFatalError');
    expect(textAfter).toMatch(/^readme: \{\}$/m);
    const codes = fixed.diagnostics.map((diagnostic) => diagnostic.code);
    expect(codes).not.toContain('Config/DefaultApplied');
    expect(codes).not.toContain('Config/FatalNotSuppressible');
  });

  it('is idempotent: a second run changes nothing', async () => {
    const request = prepare((text) => replaceOnce(text, readmeSection, ''));
    await core.fixLint(request);
    const textAfterFirst = read(request, 'stainless.yml');

    await core.fixLint(request);

    expect(read(request, 'stainless.yml')).toBe(textAfterFirst);
  });
});
