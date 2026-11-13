import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DiagnosticSeverity, FailOnThreshold } from '@stainlex/diagnostics';
import { TypeScriptWriter } from '@stainlex/target-typescript';
import { TargetConfigurationException } from '@stainlex/writer-kit';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createStainlexCore } from '../core.module.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/**
 * A target's contradictory config (`TargetConfigurationException`) through the real composition
 * root, raised by the one shipped writer (the Go writer is preview, so only `conformance` inspects
 * it; its own throw is covered by the Go writer's specs). `lint` and `build` both report the
 * exception's catalogued code as an Error located at the config key it names, and `build` writes
 * nothing for the blocked target (P6).
 */
describe('a target configuration error (M5b task 443)', () => {
  const core = createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  });
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-target-configuration-'));
  const conflictMessage =
    "targets.go.module_path ('a') and targets.go.options.go_module_path_override ('b') are both set and differ.";

  beforeEach(() => {
    vi.spyOn(TypeScriptWriter.prototype, 'inspect').mockImplementation(() => {
      throw new TargetConfigurationException(
        'typescript',
        'Go/ModulePathConflict',
        'targets.typescript.package_name',
        conflictMessage,
      );
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  /** Copies the acme fixture and builds a request for the copy. */
  function prepareRequest(name: string, failOn: FailOnThreshold): IBuildRequest {
    const startDirectory = join(directory, name);
    cpSync(fixtureDirectory, startDirectory, { recursive: true });
    return {
      startDirectory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn,
      isTestStepSkipped: true,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    };
  }

  it('lint reports the code as an Error at the config key the exception names, and keeps the other findings', async () => {
    const outcome = await core.lint(prepareRequest('lint', FailOnThreshold.error));

    const errors = outcome.diagnostics.filter(({ code }) => code === 'Go/ModulePathConflict');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      severity: DiagnosticSeverity.error,
      target: 'typescript',
      location: { config: { keyPath: 'targets.typescript.package_name', line: 17 } },
    });
    expect(errors[0]?.message).toContain(conflictMessage);
    expect(outcome.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'Endpoint/NotConfigured' }),
    );
    expect(outcome.isFailing).toBe(true);
  });

  it('lint does not fail the run under fail_on never, as for any other Error', async () => {
    const outcome = await core.lint(prepareRequest('lint-never', FailOnThreshold.never));

    expect(outcome.diagnostics.map(({ code }) => code)).toContain('Go/ModulePathConflict');
    expect(outcome.isFailing).toBe(false);
  });

  it('build reports the same diagnostic, blocks the target and writes nothing', async () => {
    const request = prepareRequest('build', FailOnThreshold.error);
    const outcome = await core.build(request);

    expect(outcome.diagnostics.filter(({ code }) => code === 'Go/ModulePathConflict')).toHaveLength(
      1,
    );
    expect(outcome).toMatchObject({
      error: null,
      writtenTargets: [],
      failedTargets: ['typescript'],
    });
    expect(existsSync(join(request.startDirectory, 'out/typescript'))).toBe(false);
    expect(outcome.isFailing).toBe(true);
  });
});
