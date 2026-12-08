import {
  type IRegistryPublishingModel,
  type ISdkModel,
  pypiRegistry,
  RegistryAuthMethod,
} from '@stainlex/sdk-model';
import {
  type IOutputFile,
  pinnedCheckoutActionReference,
  pinnedSetupUvActionReference,
} from '@stainlex/writer-kit';

import {
  pypiPublishScript,
  pypiPublishScriptPath,
  pypiPublishWorkflowPath,
  pypiTokenVariable,
  pypiPublishUvVersion,
} from '../constants/pypi-publish.constant.js';
import type { IDoctorCheck } from '../interfaces/i-doctor-check.js';
import type { IRegistryPublisher } from '../ports/registry-publisher.port.js';

/**
 * Publishes the Python package to PyPI: `.github/workflows/publish-pypi.yml` and
 * `bin/publish-pypi`, from `targets.python.publish.pypi` (F39, M6 task 580).
 *
 * @remarks
 * The workflow is shaped from the bot-only `an-py publish-pypi.yml@40155da` and
 * `is-py publish-pypi.yml@12b6674` (release workflow observed, §5.2): name `Publish PyPI`, run when a
 * release is published and by hand (the `is-py` shape, which F39 describes), one `publish` job on
 * `ubuntu-latest` that checks out, installs uv `0.9.13` with `astral-sh/setup-uv` and runs
 * `bash ./bin/publish-pypi`. With a token the step passes `PYPI_TOKEN` (`an-py :25`). Actions are
 * pinned by SHA (§6). Stainlex's own, UNCONFIRMED choices:
 * - under OIDC the job holds `contents: read, id-token: write` and passes no token. PyPI by OIDC is
 *   not observed in any pinned SDK (§8); the permission is the one `publish-npm.yml` shows under
 *   trusted publishing (`hy-ts :15-17`);
 * - `contents: read` in token mode, and the secret is `secrets.PYPI_TOKEN` alone, without the
 *   observed `<ORG>_PYPI_TOKEN ||` prefix, whose derivation has no source;
 * - uv installs under every edition (`is-py` installs Rye);
 * - `release_environment` is the job's `environment` (F39 "Must do"; the line is observed in
 *   `an-py publish-pypi.yml:11`), written as a quoted YAML string so free text cannot change the
 *   workflow;
 * - the header comment names no repository URL.
 */
export class PypiRegistryPublisher implements IRegistryPublisher {
  /** PyPI. */
  readonly registry: string = pypiRegistry;

  /**
   * Lists the workflow and the script, when the Python package is published to PyPI.
   *
   * @param model - the SDK model: its PyPI entry.
   * @returns the workflow, then the script; none when PyPI publishing is off.
   */
  listFiles(model: ISdkModel): IOutputFile[] {
    const pypi = this.findPypiPublishing(model);
    if (pypi === null) {
      return [];
    }
    return [
      { path: pypiPublishWorkflowPath, content: this.buildWorkflow(pypi) },
      { path: pypiPublishScriptPath, content: pypiPublishScript },
    ];
  }

  /**
   * Lists `PYPI_TOKEN` when PyPI publishing uses a token; nothing under OIDC (F39 acceptance 1).
   *
   * @param model - the SDK model.
   * @returns the token check, or none.
   */
  listDoctorChecks(model: ISdkModel): IDoctorCheck[] {
    const pypi = this.findPypiPublishing(model);
    return pypi?.authMethod === RegistryAuthMethod.token
      ? [
          {
            registry: this.registry,
            variableName: pypiTokenVariable,
            releaseEnvironment: pypi.releaseEnvironment,
          },
        ]
      : [];
  }

  /** Finds the PyPI entry of the Python package, or `null` when it is not published to PyPI. */
  private findPypiPublishing(model: ISdkModel): IRegistryPublishingModel | null {
    return (
      model.targetPackages
        .flatMap(({ registries }) => registries)
        .find(({ registry }) => registry === this.registry) ?? null
    );
  }

  /**
   * Writes the workflow.
   *
   * @param pypi - the auth method and the environment.
   */
  private buildWorkflow(pypi: IRegistryPublishingModel): string {
    const isOidc = pypi.authMethod === RegistryAuthMethod.oidc;
    const environment =
      pypi.releaseEnvironment === null
        ? ''
        : `    environment: ${JSON.stringify(pypi.releaseEnvironment)}\n`;
    const permissions = isOidc
      ? '    permissions:\n      contents: read\n      id-token: write\n'
      : '    permissions:\n      contents: read\n';
    const tokenEnvironment = isOidc
      ? ''
      : `        env:\n          ${pypiTokenVariable}: \${{ secrets.${pypiTokenVariable} }}\n`;
    return `# Runs when a GitHub release is published. Run it by hand to publish again after a failure.
name: Publish PyPI
on:
  workflow_dispatch:

  release:
    types: [published]

jobs:
  publish:
    name: publish
    runs-on: ubuntu-latest
${environment}${permissions}
    steps:
      - uses: ${pinnedCheckoutActionReference}

      - name: Install uv
        uses: ${pinnedSetupUvActionReference}
        with:
          version: '${pypiPublishUvVersion}'

      - name: Publish to PyPI
        run: |
          bash ./${pypiPublishScriptPath}
${tokenEnvironment}`;
  }
}
