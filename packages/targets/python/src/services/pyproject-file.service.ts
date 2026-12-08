import type { ISdkModel } from '@stainlex/sdk-model';
import { initialSdkVersion, type IOutputFile } from '@stainlex/writer-kit';

import {
  classifiersAfterVersions,
  classifiersBeforeVersions,
  hatchBuildSystemLines,
  renderRyeFormLines,
  uvFormLines,
} from '../constants/pyproject-package-manager.constant.js';
import {
  mypySectionLines,
  packageNameToken,
  pyrightSectionLines,
  pytestSectionLines,
  pythonVersionToken,
  ruffSectionLines,
  ruffTargetToken,
} from '../constants/pyproject-tool-sections.constant.js';
import { defaultRequiresPython } from '../constants/python-target.constant.js';
import { hasWrittenVerifiedWebhookMethod } from '../constants/webhook-method.constant.js';
import { ruffSettings } from '../constants/ruff-settings.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonVersionRangeService } from './python-version-range.service.js';

/**
 * Writes `pyproject.toml` (F22, M5 task 419): the project table, the Rye or uv package-manager form, the
 * Hatchling build tables and the tool sections.
 *
 * @remarks
 * Every shape is the observed one (`wiki/03-stainless-reference/python-output-observed-v1.md`, topic 2):
 * - The dependencies are the ranges I and O declare, with the typing-extensions, anyio, distro and
 *   sniffio entries the runtime imports (`O pyproject.toml:11-18@b90fe1f`).
 * - `requires-python` is `options.python_version_range`, else `>= 3.9`. The Python classifiers, the
 *   pyright version and the ruff target follow its lowest version, and the classifiers its upper bound.
 * - The ruff target is `ruffSettings`' (`py38`, which the observed SDKs write for a 3.9 floor,
 *   `I pyproject.toml:216@12b6674`) at the 3.9 floor, else `py3<minor>` (openai-python writes `py310`
 *   under 3.10, `P pyproject.toml:257@5e36cd3`).
 * - The form is uv when the SDK model says so (`options.use_uv`, else the edition: `python.2025-11-20`
 *   and later, resolved by the model), else Rye.
 * - No lock file is ever written (`requirements.lock`, `requirements-dev.lock`, `uv.lock`): the lock is
 *   the customer's to generate.
 * - The `standardwebhooks` extra is written by `renderOptionalDependencies` when the SDK writes a
 *   verified webhook method (task 416); the `websockets` extra is not, since no WebSocket method is.
 * - The Rye form also lists `standardwebhooks` as a dev dependency then (`L pyproject.toml:63@a345491`,
 *   which is a Rye project). The uv form does not: no observed uv SDK has a webhook method, so where
 *   it would go is UNCONFIRMED.
 */
export class PyprojectFileService {
  /**
   * @param pythonLayoutService - names the package.
   * @param pythonVersionRangeService - reads the version range.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly pythonVersionRangeService: PythonVersionRangeService,
  ) {}

  /**
   * Builds `pyproject.toml`.
   *
   * @param model - the SDK model.
   * @returns the file. It carries no generated-file header: it is not Python source.
   */
  buildPyproject(model: ISdkModel): IOutputFile {
    const packageName = this.pythonLayoutService.requirePackageName(model);
    const target = model.pythonTarget;
    const requiresPython = target?.pythonVersionRange ?? defaultRequiresPython;
    const lowestMinor = this.pythonVersionRangeService.findLowestMinor(requiresPython);
    const ruffTarget = lowestMinor === 9 ? ruffSettings['target-version'] : `py3${lowestMinor}`;
    const tables = [
      this.renderProjectTable(model, packageName, requiresPython),
      this.renderOptionalDependencies(model),
      target?.useUv === true
        ? uvFormLines
        : renderRyeFormLines(hasWrittenVerifiedWebhookMethod(model) ? ['standardwebhooks'] : []),
      hatchBuildSystemLines,
      pytestSectionLines,
      pyrightSectionLines,
      mypySectionLines,
      ruffSectionLines,
    ];
    const content = tables
      .map((lines) => lines.join('\n'))
      .join('\n\n')
      .replaceAll(packageNameToken, packageName)
      .replaceAll(pythonVersionToken, `3.${lowestMinor}`)
      .replaceAll(ruffTargetToken, ruffTarget);
    return { path: 'pyproject.toml', content: `${content}\n` };
  }

  /**
   * The `[project]` table (`I pyproject.toml:1-37@12b6674`): name, version, the dependencies, the
   * Python range and the classifiers.
   */
  private renderProjectTable(
    model: ISdkModel,
    packageName: string,
    requiresPython: string,
  ): string[] {
    const target = model.pythonTarget;
    return [
      '[project]',
      `name = ${JSON.stringify(target?.projectName ?? packageName)}`,
      `version = ${JSON.stringify(initialSdkVersion)}`,
      'dependencies = [',
      '    "httpx>=0.23.0, <1",',
      '    "pydantic>=1.9.0, <3",',
      '    "typing-extensions>=4.14, <5",',
      '    "anyio>=3.5.0, <5",',
      '    "distro>=1.7.0, <2",',
      '    "sniffio",',
      ']',
      `requires-python = ${JSON.stringify(requiresPython)}`,
      'classifiers = [',
      ...this.listClassifiers(requiresPython, target?.licenseClassifier).map(
        (classifier, index, all) =>
          `  ${JSON.stringify(classifier)}${index < all.length - 1 ? ',' : ''}`,
      ),
      ']',
    ];
  }

  /**
   * The classifiers: the typing and audience ones, one per supported minor, the platform and topic
   * ones, then the licence's, last (`I pyproject.toml:21-37@12b6674`), when the config sets one. The
   * licence has no default: every observed SDK's is its customer's (`python-output-observed-v1.md`,
   * topic 2).
   */
  private listClassifiers(requiresPython: string, licenseClassifier: string | undefined): string[] {
    return [
      ...classifiersBeforeVersions,
      ...this.pythonVersionRangeService
        .listSupportedMinors(requiresPython)
        .map((minor) => `Programming Language :: Python :: 3.${minor}`),
      ...classifiersAfterVersions,
      ...(licenseClassifier === undefined ? [] : [licenseClassifier]),
    ];
  }

  /**
   * The `[project.optional-dependencies]` table: the `aiohttp` extra that `DefaultAioHttpClient` names
   * (`I pyproject.toml:43-44@12b6674`, `O pyproject.toml:43-44@b90fe1f`), then, when the SDK writes a
   * verified webhook method, the Standard Webhooks extra under `standardwebhooks_extra_name`, at the
   * range lithic-python declares (`L pyproject.toml:45@a345491`). The scope check refuses the SDK
   * when the name is unset, so none is guessed here. The WebSocket extra is not written: no WebSocket
   * method is (phase 3).
   */
  private renderOptionalDependencies(model: ISdkModel): string[] {
    const webhooksExtraName = model.pythonTarget?.standardwebhooksExtraName;
    return [
      '[project.optional-dependencies]',
      'aiohttp = ["aiohttp", "httpx_aiohttp>=0.1.9"]',
      ...(hasWrittenVerifiedWebhookMethod(model) && webhooksExtraName !== undefined
        ? [`${webhooksExtraName} = ["standardwebhooks >= 1.0.1, < 2"]`]
        : []),
    ];
  }
}
