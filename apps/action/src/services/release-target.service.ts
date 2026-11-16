import { readFile } from 'node:fs/promises';
import { join, posix } from 'node:path';

import type {
  IConfigModule,
  IReleaseAssetConfig,
  ISkippableTargetConfig,
  IStainlessConfig,
} from '@stainlex/config';
import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import type { IReleaseAsset } from '@stainlex/repo';

import { releaseAssetContentType } from '../constants/release-mode.constant.js';
import { ReleaseModeRefusedException } from '../exceptions/release-mode-refused.exception.js';
import type { IReleaseAssetSource } from '../interfaces/i-release-asset-source.js';
import type { IReleaseTarget } from '../interfaces/i-release-target.js';

/** The release branch when neither `publish.release.branch` nor `production_repo` names one (F38). */
const fallbackReleaseBranch = 'main';

/**
 * Resolves the release settings of the SDK repository a release run is in, from `stainless.yml`,
 * and reads the release assets (F38, F39; M6 task 591).
 *
 * @remarks
 * An SDK repository does not hold `stainless.yml`, so the workflow names it with `config_path`. The
 * target is the one whose `production_repo` names the repository the run is in (`owner/repo`,
 * compared ignoring case and any `#branch`): a stainlex rule, UNCONFIRMED against Stainless, whose
 * hosted service knew the repository of each target. Every key read here is used, never dropped
 * (P1): `publish.release.branch`, `publish.release.prerelease`, `publish.github.release_assets` and
 * `codeflow.reviewers`.
 */
export class ReleaseTargetService {
  /**
   * @param configModule - loads and validates `stainless.yml`.
   */
  constructor(private readonly configModule: IConfigModule) {}

  /**
   * Loads the config and resolves the repository's target.
   *
   * @param configPath - the `stainless.yml` the workflow names.
   * @param repository - `owner/repo`, the repository the run is in.
   * @param collector - receives the config's Errors and Fatals when it is invalid or malformed, each
   *   with its location. Its Notes and Warnings (a default applied, a deprecated key) concern the
   *   build that reads the whole config, which reports them, so they are not repeated in every
   *   release run.
   * @returns the target's release settings.
   * @throws ConfigFileNotFoundException when the file does not exist.
   * @throws PipelineStoppedException when the file is not well-formed YAML or JSON; its located
   *   Fatal is in `collector`.
   * @throws ReleaseModeRefusedException when the config is invalid, or no target or more than one
   *   names the repository, or an asset entry has no path.
   */
  resolveTarget(
    configPath: string,
    repository: string,
    collector: DiagnosticCollector,
  ): IReleaseTarget {
    const { configLoaderService, configValidationService } = this.configModule;
    const configCollector = new DiagnosticCollector(diagnosticCatalogue);
    let config: IStainlessConfig | null = null;
    try {
      const document = configLoaderService.load(configPath, configCollector);
      config = configValidationService.validate(document, configCollector);
    } finally {
      if (config === null) {
        const blocking = [DiagnosticSeverity.error, DiagnosticSeverity.fatal];
        configCollector
          .list()
          .filter((finding) => blocking.includes(finding.severity))
          .forEach((finding) => collector.add(finding));
      }
    }
    if (config === null) {
      throw new ReleaseModeRefusedException(`${configPath} is not a valid config`);
    }
    const [name, target] = this.findTarget(config, repository);
    return this.toReleaseTarget(name, target, config.codeflow?.reviewers ?? []);
  }

  /**
   * Reads the release keys of the repository's target.
   *
   * @param name - the target's name.
   * @param target - its block in `targets`.
   * @param reviewers - `codeflow.reviewers`.
   * @returns the release settings, each key's default applied.
   */
  private toReleaseTarget(
    name: string,
    target: ISkippableTargetConfig,
    reviewers: readonly string[],
  ): IReleaseTarget {
    const { release = {}, github = {} } = target.publish ?? {};
    const { release_assets: assets = [] } = github;
    return {
      name,
      releaseBranch: release.branch ?? this.resolveRepositoryBranch(target),
      prerelease: release.prerelease ?? false,
      assets: assets.map((entry) => this.toAssetSource(entry)),
      reviewers,
    };
  }

  /**
   * The release branch when `publish.release.branch` is unset: the `#branch` of `production_repo`,
   * else `main` (F38).
   */
  private resolveRepositoryBranch(target: ISkippableTargetConfig): string {
    const [, repositoryBranch = ''] = (target.production_repo ?? '').split('#');
    return repositoryBranch === '' ? fallbackReleaseBranch : repositoryBranch;
  }

  /**
   * Reads each asset's file from the checkout.
   *
   * @param repositoryPath - the checkout's root, which every asset path is relative to.
   * @param assets - the assets the target names.
   * @returns each asset's name, media type and bytes, in config order.
   * @throws ReleaseModeRefusedException when a path leaves the repository or names no file.
   */
  async readAssets(
    repositoryPath: string,
    assets: readonly IReleaseAssetSource[],
  ): Promise<IReleaseAsset[]> {
    const read: IReleaseAsset[] = [];
    for (const asset of assets) {
      const path = posix.normalize(asset.path.replaceAll('\\', '/'));
      const isInside =
        path !== '.' &&
        !posix.isAbsolute(path) &&
        !/^[A-Za-z]:/.test(path) &&
        !path.split('/').includes('..');
      if (!isInside) {
        throw new ReleaseModeRefusedException(
          `the release asset '${asset.path}' is not a path inside the repository`,
        );
      }
      const bytes = await readFile(join(repositoryPath, path)).catch(() => null);
      if (bytes === null) {
        throw new ReleaseModeRefusedException(`the release asset '${asset.path}' is not a file`);
      }
      read.push({ name: asset.name, contentType: releaseAssetContentType, bytes });
    }
    return read;
  }

  /**
   * Picks the one target whose `production_repo` names the repository.
   *
   * @throws ReleaseModeRefusedException when none or more than one does.
   */
  private findTarget(
    config: IStainlessConfig,
    repository: string,
  ): [string, ISkippableTargetConfig] {
    const targets: Readonly<Record<string, ISkippableTargetConfig | undefined>> = {
      ...config.targets,
    };
    const matches = Object.keys(targets)
      .flatMap((name): Array<[string, ISkippableTargetConfig]> => {
        const target = targets[name];
        return target !== undefined && this.namesRepository(target.production_repo, repository)
          ? [[name, target]]
          : [];
      })
      .sort(([left], [right]) => (left < right ? -1 : Number(left > right)));
    const [match] = matches;
    if (match === undefined || matches.length > 1) {
      const found = matches.length === 0 ? 'none' : matches.map(([name]) => name).join(', ');
      throw new ReleaseModeRefusedException(
        `exactly one target's production_repo must name ${repository}, and ${found} does`,
      );
    }
    return match;
  }

  private namesRepository(productionRepo: string | null | undefined, repository: string): boolean {
    const [slug = ''] = (productionRepo ?? '').split('#');
    return slug !== '' && slug.toLowerCase() === repository.toLowerCase();
  }

  /**
   * Names an asset entry: a bare path is shown by its file name, an object by its `name` when it
   * has one. Naming a bare path by its file name is a stainlex choice, UNCONFIRMED.
   *
   * @throws ReleaseModeRefusedException when an object entry has no path.
   */
  private toAssetSource(entry: string | IReleaseAssetConfig): IReleaseAssetSource {
    const path = typeof entry === 'string' ? entry : (entry.path ?? '');
    if (path === '') {
      throw new ReleaseModeRefusedException('a publish.github.release_assets entry has no path');
    }
    const name = typeof entry === 'string' ? undefined : entry.name;
    return { name: name ?? posix.basename(path.replaceAll('\\', '/')), path };
  }
}
