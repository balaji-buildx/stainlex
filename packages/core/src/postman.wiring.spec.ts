import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DomainException } from '@stainlex/diagnostics';
import type { IMonitorBuildSource } from '@stainlex/monitor';
import { PostmanConverterMissingException } from '@stainlex/postman';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { createStainlexCore } from './core.module.js';
import type { ICoreOptions } from './interfaces/i-core-options.js';

/** The acme M0 fixture: a workspace, a config and a spec that build. */
const acmeDirectory = fileURLToPath(new URL('../../../test/fixtures/acme/m0/', import.meta.url));

/** The fixed ports every core here is built with. */
const fixedOptions: ICoreOptions = {
  clock: { now: () => new Date(0) },
  random: { nextFloat: () => 0.5 },
};

/**
 * A build source starting in a directory, with every input discovered.
 *
 * @param startDirectory - where discovery starts.
 * @returns the source.
 */
function createBuildSource(startDirectory: string): IMonitorBuildSource {
  return {
    startDirectory,
    configOverride: null,
    specOverrides: [],
    isVerbose: false,
    allowRemoteRefs: false,
  };
}

describe('createPostmanMethods (F49, task 1408)', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-postman-wiring-'));

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  it('throws the build failure and writes nothing when there is no config, as lint does', async () => {
    const { postman } = createStainlexCore(fixedOptions);

    const generating = postman.generate({
      buildSource: createBuildSource(temporaryRoot),
      outputDirectory: 'postman',
      isDryRun: false,
    });

    await expect(generating).rejects.toBeInstanceOf(DomainException);
    expect(readdirSync(temporaryRoot)).toEqual([]);
  });

  it('fails with the build diagnostics when the spec does not load', async () => {
    const startDirectory = mkdtempSync(join(temporaryRoot, 'broken-spec-'));
    cpSync(acmeDirectory, startDirectory, { recursive: true });
    writeFileSync(join(startDirectory, 'openapi.yml'), 'openapi: [unclosed\n');

    const outcome = await createStainlexCore(fixedOptions).postman.generate({
      buildSource: createBuildSource(startDirectory),
      outputDirectory: 'postman',
      isDryRun: false,
    });

    expect(outcome.isFailing).toBe(true);
    expect(outcome.diagnostics.length).toBeGreaterThan(0);
    expect(readdirSync(startDirectory)).not.toContain('postman');
  });

  it('converts the transformed spec through an overriding converter part', async () => {
    const missing = new PostmanConverterMissingException('/cache', 'no marker.');
    const convert = vi.fn(() => Promise.reject(missing));
    const { postman } = createStainlexCore({
      ...fixedOptions,
      postmanPartOverrides: { converter: { convert } },
    });

    await expect(
      postman.generate({
        buildSource: createBuildSource(acmeDirectory),
        outputDirectory: 'postman',
        isDryRun: true,
      }),
    ).rejects.toBe(missing);
    expect(convert).toHaveBeenCalledTimes(1);
  });
});
