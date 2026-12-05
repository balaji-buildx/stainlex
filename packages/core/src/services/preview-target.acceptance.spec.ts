import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticSeverity, FailOnThreshold } from '@stainlex/diagnostics';
import { afterAll, describe, expect, it } from 'vitest';

import { createStainlexCore } from '../core.module.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/** The fixture's workspace file with an output path for Python beside TypeScript's. */
const workspaceWithPython =
  '{"openapi_spec":"../openapi.yml","stainless_config":"../stainless.yml","targets":{"typescript":{"output_path":"../out/typescript"},"python":{"output_path":"../out/python"}}}';

/**
 * Which targets `build` writes (ruling ON-22), through the real composition root. The Python writer is
 * shipped (task 520-P), so a TypeScript-and-Python config writes both. The Go writer is still a preview
 * target: registering it leaves a TypeScript-and-Go config exactly as it was before the writer existed.
 * TypeScript is written; Go raises its one `Config/NotYetHonoured` Warning and is not built, so the run
 * has no Error.
 */
describe('which targets build writes', () => {
  const core = createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  });
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-preview-target-'));

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('writes TypeScript and Python, with no Config/NotYetHonoured for Python (520-P)', async () => {
    cpSync(fixtureDirectory, directory, { recursive: true });
    const configPath = join(directory, 'stainless.yml');
    writeFileSync(
      configPath,
      `${readFileSync(configPath, 'utf8').trimEnd()}\n  python: { package_name: acme }\n`,
    );
    writeFileSync(join(directory, '.stainless/workspace.json'), workspaceWithPython);

    const outcome = await core.build({
      startDirectory: directory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: FailOnThreshold.error,
      isTestStepSkipped: true,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    });

    expect(outcome.writtenTargets.map(({ target }) => target)).toEqual(['typescript', 'python']);
    expect(outcome.failedTargets).toEqual([]);
    expect(outcome.error).toBeNull();
    expect(
      outcome.diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error),
    ).toEqual([]);
    expect(
      outcome.diagnostics.filter(({ target }) => target === 'python').map(({ code }) => code),
    ).not.toContain('Config/NotYetHonoured');
    expect(outcome.isFailing).toBe(false);
  });

  it('writes TypeScript, skips Go with its Warning, and raises no Error (M4 task 326, Go still preview)', async () => {
    const goDirectory = join(directory, 'go');
    cpSync(fixtureDirectory, goDirectory, { recursive: true });
    const configPath = join(goDirectory, 'stainless.yml');
    writeFileSync(
      configPath,
      `${readFileSync(configPath, 'utf8').trimEnd()}\n  go: { package_name: acme, options: { go_module_path_override: example.invalid/acme-go, enable_v2: true } }\n`,
    );

    const outcome = await core.build({
      startDirectory: goDirectory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: FailOnThreshold.error,
      isTestStepSkipped: true,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    });

    expect(outcome.writtenTargets.map(({ target }) => target)).toEqual(['typescript']);
    expect(
      outcome.diagnostics.filter(({ severity }) => severity === DiagnosticSeverity.error),
    ).toEqual([]);
    expect(
      outcome.diagnostics.filter(({ target }) => target === 'go').map(({ code }) => code),
    ).toEqual(['Config/NotYetHonoured']);
    expect(outcome.isFailing).toBe(false);
  });
});
