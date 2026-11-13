import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { createStainlexCore } from '../core.module.js';
import { createAcmeBuildRequest } from './acme-model.spec-support.js';
import { CheckCommandRunnerService } from './check-command-runner.service.js';
import { ReadmeBlockCheckService } from './readme-block-check.service.js';
import { replaceOnce } from '../../../../test/support/replace-once.mjs';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/**
 * The npm publisher through the real composition root (F39, M6 task 579): `publish.npm` reaches the
 * TypeScript output as `publish-npm.yml` and `bin/publish-npm`, and the key is honoured. The checks
 * are faked, so no toolchain runs.
 */
describe('TargetBuildService writes the registry publishers’ files (F39, task 579)', () => {
  const core = createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  });
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-target-publishing-'));

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['{ auth_method: oidc }', 'id-token: write', []],
    ['true', 'NPM_TOKEN: ', ['TypeScript/PublishingWithoutOIDC']],
  ])(
    'publish.npm: %s writes publish-npm.yml and bin/publish-npm beside the SDK',
    async (npmSetting, workflowLine, publishingCodes) => {
      const directory = mkdtempSync(join(temporaryRoot, 'run-'));
      cpSync(fixtureDirectory, directory, { recursive: true });
      const configPath = join(directory, 'stainless.yml');
      writeFileSync(
        configPath,
        replaceOnce(
          readFileSync(configPath, 'utf8'),
          'typescript: { package_name: acme }',
          `typescript: { package_name: acme, publish: { npm: ${npmSetting} } }`,
        ),
      );
      vi.spyOn(CheckCommandRunnerService.prototype, 'run').mockResolvedValue(true);
      vi.spyOn(ReadmeBlockCheckService.prototype, 'check').mockResolvedValue();

      const outcome = await core.build(createAcmeBuildRequest(directory));

      const codes = outcome.diagnostics.map(({ code }) => code);
      expect(codes).not.toContain('Config/NotYetHonoured');
      expect(codes.filter((code) => code.startsWith('TypeScript/Publishing'))).toEqual(
        publishingCodes,
      );
      const read = (path: string): string =>
        readFileSync(join(directory, 'out/typescript', path), 'utf8');
      expect(read('.github/workflows/publish-npm.yml')).toContain(workflowLine);
      expect(read('bin/publish-npm')).toContain('npm view "$PACKAGE_NAME@$VERSION" version');
    },
  );
});
