import {
  type IRegistryPublishingModel,
  type ISdkModel,
  npmRegistry,
  pypiRegistry,
  RegistryAuthMethod,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { loadAcmeFixture } from '../../../artefacts/src/services/acme-fixture.spec-support.js';
import { NpmRegistryPublisher } from './npm.registry-publisher.js';
import { PypiRegistryPublisher } from './pypi.registry-publisher.js';
import { ReleaseDoctorService } from './release-doctor.service.js';

const { model: acmeModel } = await loadAcmeFixture();
const releaseDoctorService = new ReleaseDoctorService();
const npmPublisher = new NpmRegistryPublisher();
const pypiPublisher = new PypiRegistryPublisher();
const workflowPath = '.github/workflows/release-doctor.yml';
const scriptPath = 'bin/check-release-environment';

/** The registry entry for an auth method, or none when the package is not published there. */
function entry(
  registry: string,
  authMethod: RegistryAuthMethod | null,
): IRegistryPublishingModel[] {
  return authMethod === null ? [] : [{ registry, authMethod, releaseEnvironment: null }];
}

/** The acme model whose TypeScript package is published to npm and whose Python package to PyPI. */
function publishing(
  npmAuth: RegistryAuthMethod | null,
  pypiAuth: RegistryAuthMethod | null,
): ISdkModel {
  return {
    ...acmeModel,
    targetPackages: [
      { target: 'typescript', packageName: 'acme', registries: entry(npmRegistry, npmAuth) },
      { target: 'python', packageName: 'acme', registries: entry(pypiRegistry, pypiAuth) },
    ],
  };
}

/** Reads one written file's text, for both publishers. */
function readFile(model: ISdkModel, path: string): string {
  const file = releaseDoctorService
    .listFiles(model, [npmPublisher, pypiPublisher])
    .find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`${path} was not written`);
  }
  return file.content;
}

describe('ReleaseDoctorService (F39, task 582)', () => {
  it('writes the workflow, then the script, when a package is published', () => {
    const files = releaseDoctorService.listFiles(publishing(RegistryAuthMethod.token, null), [
      npmPublisher,
    ]);

    expect(files.map(({ path }) => path)).toEqual([workflowPath, scriptPath]);
  });

  it('writes nothing when no registry is published to: publish off, a skipped target, publish_packages: false', () => {
    expect(
      releaseDoctorService.listFiles(publishing(null, null), [npmPublisher, pypiPublisher]),
    ).toEqual([]);
    expect(releaseDoctorService.listFiles(publishing(null, null), [])).toEqual([]);
  });

  it('a target whose own publishers write nothing gets no doctor, whatever another target publishes', () => {
    expect(
      releaseDoctorService.listFiles(publishing(null, RegistryAuthMethod.token), [npmPublisher]),
    ).toEqual([]);
  });

  it('passes each token secret to the script step, in name order, and checks them in the script', () => {
    const model = publishing(RegistryAuthMethod.token, RegistryAuthMethod.token);

    expect(parse(readFile(model, workflowPath))).toEqual({
      name: 'Release Doctor',
      on: { pull_request: { branches: ['main'] }, workflow_dispatch: null },
      jobs: {
        release_doctor: {
          name: 'release doctor',
          'runs-on': 'ubuntu-latest',
          if: "github.event_name == 'workflow_dispatch' || startsWith(github.head_ref, 'release-please')",
          permissions: { contents: 'read' },
          steps: [
            { uses: 'actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803' },
            {
              name: 'Check release environment',
              run: 'bash ./bin/check-release-environment\n',
              env: {
                NPM_TOKEN: `\${{ secrets.NPM_TOKEN }}`,
                PYPI_TOKEN: `\${{ secrets.PYPI_TOKEN }}`,
              },
            },
          ],
        },
      },
    });
    const script = readFile(model, scriptPath);
    expect(script).toContain(`"\${NPM_TOKEN:-}"`);
    expect(script).toContain(`"\${PYPI_TOKEN:-}"`);
  });

  it('under OIDC checks nothing: the step has no env and the script has no variable (F39 acceptance 1)', () => {
    const model = publishing(RegistryAuthMethod.oidc, null);

    expect(readFile(model, workflowPath)).not.toContain('env:');
    expect(readFile(model, workflowPath)).not.toContain('NPM_TOKEN');
    expect(readFile(model, scriptPath)).not.toContain('NPM_TOKEN');
  });

  it('checks only the token registry when one registry is OIDC and the other a token', () => {
    const script = readFile(
      publishing(RegistryAuthMethod.oidc, RegistryAuthMethod.token),
      scriptPath,
    );

    expect(script).toContain('PYPI_TOKEN');
    expect(script).not.toContain('NPM_TOKEN');
  });
});
