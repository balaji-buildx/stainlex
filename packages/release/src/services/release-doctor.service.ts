import type { ISdkModel } from '@stainlex/sdk-model';
import { type IOutputFile, pinnedCheckoutActionReference } from '@stainlex/writer-kit';

import {
  buildReleaseDoctorScript,
  releaseDoctorScriptPath,
  releaseDoctorWorkflowPath,
} from '../constants/release-doctor.constant.js';
import type { IRegistryPublisher } from '../ports/registry-publisher.port.js';

/**
 * Writes the release doctor: `.github/workflows/release-doctor.yml` and
 * `bin/check-release-environment`, which fail a release early when a token the publish steps read is
 * unset (F39, M6 task 582).
 *
 * @remarks
 * Shaped from `is-py release-doctor.yml:2-6@12b6674` and `an-py release-doctor.yml@40155da` (release
 * workflow observed, §5.5): name `Release Doctor`, one `release_doctor` job on `ubuntu-latest` that
 * checks out and runs `bash ./bin/check-release-environment`, passing each secret it checks. It runs
 * on a pull request into `main` and by hand (the `is-py`, `is-ts` and `hy-ts` shape; the push shape
 * of `an-py` is the other, and which is current is UNCONFIRMED), only for a manual run or a head
 * branch starting `release-please`. The checks are the publishers' own (`listDoctorChecks`), so the
 * doctor checks exactly the variables the publish steps use (§5.5). Stainlex's own, UNCONFIRMED
 * choices:
 * - no repository-name condition and no `next` head branch: the first needs a repository name the
 *   model does not hold, the second is Stainless's hosted release branch;
 * - the job has no `environment` (the pull-request shape has none), so a secret held in a GitHub
 *   environment is not visible to it;
 * - the doctor is written only where a publish workflow is, and a registry published under OIDC adds
 *   no check, leaving the script with an empty list as `hy-ts` has;
 * - `contents: read`, and the checked secret names without an organisation prefix.
 */
export class ReleaseDoctorService {
  /**
   * Lists the workflow and the script, when any of the publishers writes a publish workflow.
   *
   * @param model - the SDK model: what each publisher publishes.
   * @param publishers - the registry publishers of the target being written. A target that is not
   *   published (a skipped target, `publish_packages: false`) has none that write, so it gets no doctor.
   * @returns the workflow, then the script; none when nothing is published.
   */
  listFiles(model: ISdkModel, publishers: readonly IRegistryPublisher[]): IOutputFile[] {
    if (publishers.every((publisher) => publisher.listFiles(model).length === 0)) {
      return [];
    }
    const variableNames = [
      ...new Set(
        publishers
          .flatMap((publisher) => publisher.listDoctorChecks(model))
          .map(({ variableName }) => variableName),
      ),
    ].sort();
    return [
      { path: releaseDoctorWorkflowPath, content: this.buildWorkflow(variableNames) },
      { path: releaseDoctorScriptPath, content: buildReleaseDoctorScript(variableNames) },
    ];
  }

  /**
   * Writes the workflow.
   *
   * @param variableNames - the secrets the script checks, passed to its step.
   */
  private buildWorkflow(variableNames: readonly string[]): string {
    const secrets = variableNames
      .map((variableName) => `          ${variableName}: \${{ secrets.${variableName} }}\n`)
      .join('');
    const environment = secrets === '' ? '' : `        env:\n${secrets}`;
    return `# Checks the secrets the publish workflows read. Run it by hand before a release.
name: Release Doctor
on:
  pull_request:
    branches:
      - main
  workflow_dispatch:

jobs:
  release_doctor:
    name: release doctor
    runs-on: ubuntu-latest
    if: github.event_name == 'workflow_dispatch' || startsWith(github.head_ref, 'release-please')
    permissions:
      contents: read

    steps:
      - uses: ${pinnedCheckoutActionReference}

      - name: Check release environment
        run: |
          bash ./${releaseDoctorScriptPath}
${environment}`;
  }
}
