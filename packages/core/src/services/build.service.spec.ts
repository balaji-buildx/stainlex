import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { createStainlexCore } from '../core.module.js';
import { createAcmeBuildRequest, stubTargetWrites } from './acme-model.spec-support.js';
import { BuildService } from './build.service.js';

describe('BuildService.buildWithModel', () => {
  const emptyDirectory = mkdtempSync(join(tmpdir(), 'stainlex-build-with-model-'));

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(() => {
    rmSync(emptyDirectory, { recursive: true, force: true });
  });

  /**
   * Finds the composition root's own `BuildService`, through the `lint` it runs.
   *
   * @returns the instance `createStainlexCore` wired.
   */
  async function resolveWiredBuildService(): Promise<BuildService> {
    const lint = vi.spyOn(BuildService.prototype, 'lint');
    const core = createStainlexCore({
      clock: { now: () => new Date(0) },
      random: { nextFloat: () => 0.5 },
    });
    await core.lint(createAcmeBuildRequest());
    const [buildService] = lint.mock.contexts;
    lint.mockRestore();
    if (!(buildService instanceof BuildService)) {
      throw new Error('createStainlexCore did not run lint through a BuildService');
    }
    return buildService;
  }

  it("buildWithModel returns the write stage's model, and null when the run stopped earlier", async () => {
    const buildService = await resolveWiredBuildService();
    const buildTargets = stubTargetWrites();

    const built = await buildService.buildWithModel(createAcmeBuildRequest());
    const stopped = await buildService.buildWithModel(createAcmeBuildRequest(emptyDirectory));

    expect(built.outcome.isFailing).toBe(false);
    expect(buildTargets).toHaveBeenCalledTimes(1);
    expect(built.model).not.toBeNull();
    expect(built.model).toBe(buildTargets.mock.calls[0]?.[0].model);
    expect(stopped.outcome.isFailing).toBe(true);
    expect(stopped.model).toBeNull();
  });
});
