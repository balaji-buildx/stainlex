import {
  type GitTagService,
  type IRelease,
  type IReleaseHost,
  ReviewRequestState,
} from '@stainlex/repo';

import { releaseTagPrefix } from '../constants/changelog.constant.js';
import { ReleasePublicationInvalidException } from '../exceptions/release-publication-invalid.exception.js';
import { ReleaseTagMovedException } from '../exceptions/release-tag-moved.exception.js';
import type { IReleasePublicationOutcome } from '../interfaces/i-release-publication-outcome.js';
import type { IReleasePublicationRequest } from '../interfaces/i-release-publication-request.js';
import type { ReleaseTitleService } from './release-title.service.js';

/**
 * Tags the release commit and creates the forge release when a release PR has merged (F38 "Tags":
 * the tag, then a forge release whose notes are the changelog section).
 *
 * @remarks
 * Every step first looks at what is in place, so a rerun after any failure writes only what is
 * missing and a run that finds everything writes nothing:
 * - **Version.** From the merged PR's title by `pull-request-title-pattern`, so a person's title
 *   override is the version released ("Overrides"). Not from the manifest, which a title edit made
 *   after the last run leaves stale.
 * - **Tag.** `v<version>` when `include-v-in-tag` is `true`, else `<version>`, pushed to the release
 *   commit. A tag the remote holds at another commit raises `ReleaseTagMovedException`: a tag is
 *   never moved (P5).
 * - **Release.** Named by its tag, with the changelog section (heading included) as notes, marked a
 *   pre-release by `targets.*.publish.release.prerelease`. The release's name and the notes'
 *   heading are stainlex's choices (UNCONFIRMED against Stainless). It is created after the tag,
 *   so a release that failed to create is retried without pushing the tag again.
 * - **Assets.** Each of `targets.*.publish.github.release_assets` the release does not hold yet, by
 *   file name, so an upload that failed part-way is completed by the rerun.
 *
 * A host with no forge answers `createRelease` with `null`: the tag alone is the release.
 */
export class ReleasePublicationService {
  /**
   * @param host - finds and creates the forge release and attaches its assets.
   * @param tags - reads and pushes the tag on the remote.
   * @param titles - reads the version out of the merged PR's title.
   */
  constructor(
    private readonly host: IReleaseHost,
    private readonly tags: GitTagService,
    private readonly titles: ReleaseTitleService,
  ) {}

  /**
   * Publishes a merged release PR.
   *
   * @param request - the merged PR, the release commit and the release's files.
   * @returns what this run wrote.
   * @throws ReleasePublicationInvalidException when the PR is not merged, its title has no version,
   *   or `CHANGELOG.md` has no section for it.
   * @throws ReleaseTagMovedException when the remote's tag points at another commit.
   * @throws GitCommandFailedException when git cannot reach the remote.
   * @throws ForgeRequestFailedException when the forge refuses a call.
   */
  async publish(request: IReleasePublicationRequest): Promise<IReleasePublicationOutcome> {
    const version = this.resolveVersion(request);
    const notes = this.extractNotes(request, version);
    const tag = `${request.config.includeVInTag ? releaseTagPrefix : ''}${version}`;
    const isTagPushed = await this.ensureTag(request, tag);
    const existing = await this.host.findRelease(tag);
    const release = existing ?? (await this.createRelease(request, tag, notes));
    const uploadedAssetNames =
      release === null ? [] : await this.uploadMissingAssets(request, release);
    return {
      version,
      tag,
      isTagPushed,
      isReleaseCreated: existing === null && release !== null,
      uploadedAssetNames,
    };
  }

  /**
   * Reads the released version out of the merged PR.
   *
   * @param request - the publication request.
   * @returns the version.
   * @throws ReleasePublicationInvalidException when the PR is not merged or its title has no version.
   */
  private resolveVersion(request: IReleasePublicationRequest): string {
    const { title, state } = request.mergedRequest;
    if (state !== ReviewRequestState.merged) {
      throw new ReleasePublicationInvalidException(title, `it is ${state}, not merged`);
    }
    const version = this.titles.readReleasedVersion(title, request.config.pullRequestTitlePattern);
    if (version === null) {
      throw new ReleasePublicationInvalidException(
        title,
        `its title has no semantic version where '${request.config.pullRequestTitlePattern}' puts one`,
      );
    }
    return version;
  }

  /**
   * Cuts a version's section out of `CHANGELOG.md`: its `## <version> (` heading to the next `## `.
   *
   * @param request - the publication request.
   * @param version - the released version.
   * @returns the section, heading included, trimmed.
   * @throws ReleasePublicationInvalidException when there is no such section.
   */
  private extractNotes(request: IReleasePublicationRequest, version: string): string {
    const lines = request.changelog.split('\n');
    const start = lines.findIndex((line) => line.startsWith(`## ${version} (`));
    if (start === -1) {
      throw new ReleasePublicationInvalidException(
        request.mergedRequest.title,
        `CHANGELOG.md has no section for ${version}`,
      );
    }
    const length = lines.slice(start + 1).findIndex((line) => line.startsWith('## '));
    const end = length === -1 ? lines.length : start + 1 + length;
    return lines.slice(start, end).join('\n').trim();
  }

  /**
   * Pushes the tag unless the remote holds it already.
   *
   * @param request - the publication request.
   * @param tag - the tag.
   * @returns whether it was pushed.
   * @throws ReleaseTagMovedException when the remote's tag points at another commit.
   */
  private async ensureTag(request: IReleasePublicationRequest, tag: string): Promise<boolean> {
    const { repositoryPath, remote, releaseCommit } = request;
    const taggedCommit = await this.tags.findRemoteTagCommit(repositoryPath, remote, tag);
    if (taggedCommit === null) {
      await this.tags.pushTag(repositoryPath, remote, tag, releaseCommit);
      return true;
    }
    if (taggedCommit !== releaseCommit) {
      throw new ReleaseTagMovedException(tag, taggedCommit, releaseCommit);
    }
    return false;
  }

  /**
   * Creates the forge release.
   *
   * @param request - the publication request.
   * @param tag - the release's tag.
   * @param notes - the changelog section.
   * @returns the release, or `null` when the host has no forge.
   */
  private createRelease(
    request: IReleasePublicationRequest,
    tag: string,
    notes: string,
  ): Promise<IRelease | null> {
    return this.host.createRelease({
      tag,
      name: tag,
      body: notes,
      prerelease: request.prerelease,
    });
  }

  /**
   * Attaches each asset the release does not hold yet.
   *
   * @param request - the publication request.
   * @param release - the release as the host holds it.
   * @returns the names uploaded.
   */
  private async uploadMissingAssets(
    request: IReleasePublicationRequest,
    release: IRelease,
  ): Promise<readonly string[]> {
    const missing = request.assets.filter((asset) => !release.assetNames.includes(asset.name));
    for (const asset of missing) {
      await this.host.uploadAsset(release.id, asset);
    }
    return missing.map((asset) => asset.name);
  }
}
