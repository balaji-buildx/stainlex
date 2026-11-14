import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';
import {
  type IReleaseConfig,
  type IVersionRules,
  releaseConfigFileName,
  ReleaseFileInvalidException,
  releaseManifestFileName,
  releaseTagPrefix,
  rootPackagePath,
} from '@stainlex/release';

import { ReleaseRepositoryUrlException } from '../exceptions/release-repository-url.exception.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IReleaseStatusOutcome } from '../interfaces/i-release-status-outcome.js';
import type { IReleaseStatusParts } from '../interfaces/i-release-status-parts.js';

/** The remote the changelog's repository address comes from. */
const originRemote = 'origin';

/** The revision the commits since the last release run up to. */
const releaseTip = 'HEAD';

/** `git@host:owner/repo.git`, the form git calls scp-like. */
const scpLikeUrlPattern = /^[^@/:]+@([^:/]+):(.+?)(?:\.git)?\/?$/;

/** `ssh://`, `git://`, `http://` or `https://`, with optional user and port, then `host/owner/repo.git`. */
const schemeUrlPattern =
  /^(?:ssh|git|https?):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/;

/**
 * Answers `stainlex release status` (F38, F42): the next version, the changelog preview and the
 * maturity-ladder position, from the local repository alone.
 *
 * @remarks
 * - Offline: it reads the release files and git's own stores, and runs the lint pass. It never
 *   fetches, so a tag the clone lacks is a `RevisionNotFoundException` of the repo package,
 *   surfaced unchanged.
 * - The commits are those from the tag of the manifest's version (`v` per `include-v-in-tag`) to
 *   `HEAD`. `HEAD` rather than `next` is a choice (UNCONFIRMED): the command reports on what is
 *   checked out, and the release PR's own branch is `next` (F38).
 * - The root package only (`.`); a manifest naming other packages is read for `.` alone.
 * - The compare link's address is the `origin` remote's, as a web address; ports are dropped, which
 *   is UNCONFIRMED for a self-hosted forge on a non-default port.
 */
export class ReleaseStatusService {
  /**
   * @param parts - the lint pass, git and the release package's services.
   */
  constructor(private readonly parts: IReleaseStatusParts) {}

  /**
   * Reads the repository's release state.
   *
   * @param request - where stainlex was run, the config and spec overrides the lint pass uses, and
   *   the `--fail-on` threshold.
   * @returns the next version, its changelog preview, the maturity position and whether a finding
   *   is at or above the threshold.
   * @throws DomainException when the lint pass fails deliberately (a missing config or spec), the
   *   release config is missing or invalid (`releaseFileInvalid`), the manifest is invalid, a tag the
   *   manifest names is not in the repository, or `origin` has no usable address
   *   (`releaseRepositoryUrl`).
   */
  async releaseStatus(request: IBuildRequest): Promise<IReleaseStatusOutcome> {
    const lintOutcome = await this.parts.buildService.lint(request);
    if (lintOutcome.error !== null) {
      throw lintOutcome.error;
    }
    const repositoryPath = await this.parts.gitRepositoryService.resolveTopLevel(
      request.startDirectory,
    );
    const collector = this.parts.diagnosticsModule.createCollector();
    const config = await this.readConfig(repositoryPath, collector);
    const currentVersion = await this.readCurrentVersion(repositoryPath);
    const commits =
      currentVersion === null
        ? []
        : await this.parts.conventionalCommitService.listCommitsSince(
            repositoryPath,
            releaseTip,
            `${config.includeVInTag ? releaseTagPrefix : ''}${currentVersion}`,
          );
    const nextVersion = this.parts.versionRulesService.resolveNextVersion(
      currentVersion,
      commits,
      this.toVersionRules(config),
    );
    const diagnostics = [...lintOutcome.diagnostics, ...collector.list()];
    const { failOnPolicyService } = this.parts.diagnosticsModule;
    return {
      currentVersion,
      nextVersion,
      changelogPreview:
        nextVersion === null
          ? null
          : this.parts.changelogWriterService.writeSection({
              version: nextVersion,
              previousVersion: currentVersion,
              repositoryUrl: await this.resolveRepositoryUrl(repositoryPath),
              includeVInTag: config.includeVInTag,
              sections: config.changelogSections,
              commits,
            }),
      maturity: this.parts.maturityLadderService.placeOnLadder(diagnostics),
      diagnostics,
      isFailing: failOnPolicyService.isFailing(diagnostics, request.failOn),
    };
  }

  /**
   * Reads the repository's `release-please-config.json`.
   *
   * @param repositoryPath - the repository's root.
   * @param collector - receives the config's findings.
   * @returns the config.
   * @throws ReleaseFileInvalidException when the file is missing or invalid.
   */
  private async readConfig(
    repositoryPath: string,
    collector: DiagnosticCollector,
  ): Promise<IReleaseConfig> {
    const text = await this.readOptionalFile(join(repositoryPath, releaseConfigFileName));
    if (text === null) {
      throw new ReleaseFileInvalidException(releaseConfigFileName, 'the file does not exist');
    }
    return this.parts.releaseConfigService.read(text, releaseConfigFileName, collector);
  }

  /**
   * Reads the root package's version from the manifest.
   *
   * @param repositoryPath - the repository's root.
   * @returns the version, or `null` when there is no manifest or it has no root entry: a new SDK.
   * @throws ReleaseFileInvalidException when the manifest is invalid.
   */
  private async readCurrentVersion(repositoryPath: string): Promise<string | null> {
    const text = await this.readOptionalFile(join(repositoryPath, releaseManifestFileName));
    if (text === null) {
      return null;
    }
    const manifest = this.parts.releaseManifestService.read(text, releaseManifestFileName);
    return this.parts.releaseManifestService.findVersion(manifest, rootPackagePath);
  }

  /**
   * Reads a file that may not exist.
   *
   * @param path - the file.
   * @returns its text, or `null` when it does not exist.
   */
  private async readOptionalFile(path: string): Promise<string | null> {
    try {
      return await readFile(path, 'utf8');
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Finds the web address the changelog's compare link points at.
   *
   * @param repositoryPath - the repository's root.
   * @returns `https://host/owner/repo`, from the `origin` remote.
   * @throws ReleaseRepositoryUrlException when there is no `origin` or its URL has no such form.
   */
  private async resolveRepositoryUrl(repositoryPath: string): Promise<string> {
    const remoteUrl = await this.parts.gitRepositoryService.readRemoteUrl(
      repositoryPath,
      originRemote,
    );
    const match =
      remoteUrl === null
        ? null
        : (scpLikeUrlPattern.exec(remoteUrl) ?? schemeUrlPattern.exec(remoteUrl));
    if (remoteUrl === null || match === null) {
      throw new ReleaseRepositoryUrlException(remoteUrl);
    }
    return `https://${match[1] ?? ''}/${match[2] ?? ''}`;
  }

  /**
   * Takes the version rules from the config. `prerelease-type` is not a supported key (the config
   * reader refuses it), so a stable version moves to a pre-release with no type.
   *
   * @param config - the release config.
   * @returns the rules `VersionRulesService` reads.
   */
  private toVersionRules(config: IReleaseConfig): IVersionRules {
    return {
      versioning: config.versioning,
      prerelease: config.prerelease,
      prereleaseType: null,
      bumpMinorPreMajor: config.bumpMinorPreMajor,
      bumpPatchForMinorPreMajor: config.bumpPatchForMinorPreMajor,
      changelogCommitTypes: config.changelogSections
        .filter((section) => !section.hidden)
        .map((section) => section.type),
    };
  }
}
