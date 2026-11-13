import { posix } from 'node:path';

import { isJsonObject, type JsonValue } from '@stainlex/config';
import type { IDatedCommit } from '@stainlex/repo';

import { configWorkspaceFiles } from '../constants/adoption-input-pinning.constant.js';
import { shortHashLength } from '../constants/adoption-layout.constant.js';
import { AdoptionRungOutcome } from '../enums/adoption-rung-outcome.enum.js';
import type { IAdoptionDatePairingParts } from '../interfaces/i-adoption-date-pairing-parts.js';
import type { IAdoptionInputPinningRequest } from '../interfaces/i-adoption-input-pinning-request.js';
import type { IBlobPairing } from '../interfaces/i-blob-pairing.js';
import type { IConfigWorkspacePaths } from '../interfaces/i-config-workspace-paths.js';
import type { IGeneratedTipWindow } from '../interfaces/i-generated-tip-window.js';
import type { IRungResult } from '../interfaces/i-rung-result.js';

/**
 * Rung 4 of `adopt`'s input-pinning ladder (F46, M7 design §3.3 step 2): for a repo whose G0
 * `.stats.yml` has no hashes, the one config-repo commit that changed the workspace's
 * `stainless_config` or `openapi_spec` between the generated commit before G0 and G0 itself.
 *
 * @remarks
 * - The result is date-paired, never pinned: `AdoptionInputPinningService` still raises
 *   `Adoption/InputsUnpinned` for it, which only a reasoned suppression settles (repo adoption §3).
 * - Zero commits or more than one in the window fail the rung. So does a pairing rung 3 did not
 *   pass, or one whose commit does not hold the candidate's config (and single-file spec) blobs,
 *   since rung 3 can only count the candidate.
 * - UNCONFIRMED, stainlex's own choices: the workspace file is read at the config repository's
 *   `HEAD`; G0's first parent is the generated commit before it, and a root G0 has no lower bound;
 *   the window is on committer time, inclusive at G0; the rung runs for any hash-less layout given
 *   `--config-repo`, not only the stlc variant the design names, since a date pairing never pins
 *   and a plain repo's config repository dates its inputs the same way.
 * - Both repositories are read only, through `GitRepositoryService`; nothing is fetched.
 */
export class AdoptionDatePairingService {
  /**
   * @param parts - the git service both repositories are read through.
   */
  constructor(private readonly parts: IAdoptionDatePairingParts) {}

  /**
   * Runs rung 4.
   *
   * @param request - the repository, its layout, the candidate and the config repository.
   * @param isCountPassed - whether rung 3 passed, which a date pairing requires.
   * @returns the rung's trace line.
   * @throws GitCommandFailedException when git cannot read either repository.
   */
  async pairByDate(
    request: IAdoptionInputPinningRequest,
    isCountPassed: boolean,
  ): Promise<IRungResult> {
    const { stats } = request.layout;
    if (stats !== null && (stats.configHash !== null || stats.openapiSpecHash !== null)) {
      return this.toResult(
        AdoptionRungOutcome.skipped,
        "G0's .stats.yml has hashes; rung 4 is for a hash-less repo",
      );
    }
    if (request.configRepositoryPath === null) {
      return this.toResult(AdoptionRungOutcome.skipped, 'no --config-repo');
    }
    const paths = await this.readWorkspacePaths(request.configRepositoryPath);
    if (paths === null) {
      return this.toResult(
        AdoptionRungOutcome.failed,
        `the config repository has no workspace file (${configWorkspaceFiles.join(' or ')}) naming stainless_config`,
      );
    }
    return this.pairInWindow(request, request.configRepositoryPath, paths, isCountPassed);
  }

  /**
   * Finds the config commits in G0's window and checks the one there is.
   *
   * @param request - the repository, its layout and the candidate.
   * @param configRepositoryPath - the config repository.
   * @param paths - the inputs its workspace file names.
   * @param isCountPassed - whether rung 3 passed.
   * @returns the trace line.
   */
  private async pairInWindow(
    request: IAdoptionInputPinningRequest,
    configRepositoryPath: string,
    paths: IConfigWorkspacePaths,
    isCountPassed: boolean,
  ): Promise<IRungResult> {
    const window = await this.readWindow(request.repositoryPath, request.layout.generatedRef);
    const commits = await this.parts.gitRepositoryService.pathHistory.listCommitsChanging(
      configRepositoryPath,
      'HEAD',
      [paths.configPath, ...(paths.specPath === null ? [] : [paths.specPath])],
      {
        afterSeconds: window.parent?.committedAtSeconds ?? null,
        untilSeconds: window.tip.committedAtSeconds,
      },
    );
    const [commit] = commits;
    if (commit === undefined || commits.length > 1) {
      return this.toResult(
        AdoptionRungOutcome.failed,
        `${String(commits.length)} config-repo commits change ${paths.configPath} or ${paths.specPath ?? 'no spec'} between the generated commit before G0 and G0 (${this.shorten(window.tip.commit)}); exactly one is allowed`,
      );
    }
    const problem = await this.findPairingProblem(request, paths, commit, isCountPassed);
    if (problem !== null) {
      return this.toResult(AdoptionRungOutcome.failed, problem);
    }
    const committedAt = new Date(commit.committedAtSeconds * 1000).toISOString();
    return this.toResult(
      AdoptionRungOutcome.datePaired,
      `config-repo commit ${this.shorten(commit.commit)} (${committedAt}) is the one change before G0: date-paired`,
    );
  }

  /**
   * Reads G0 and the generated commit before it.
   *
   * @param repositoryPath - the repository.
   * @param generatedRef - the ref of `generated`.
   * @returns G0, dated, and its first parent, or `null` for a root G0.
   */
  private async readWindow(
    repositoryPath: string,
    generatedRef: string,
  ): Promise<IGeneratedTipWindow> {
    const { pathHistory } = this.parts.gitRepositoryService;
    const tip = await pathHistory.readDatedCommit(repositoryPath, generatedRef);
    const parent =
      tip.parent === null ? null : await pathHistory.readDatedCommit(repositoryPath, tip.parent);
    return { tip, parent };
  }

  /**
   * Checks that the date-paired commit is the candidate rung 3 counted.
   *
   * @param request - the candidate and the config repository.
   * @param paths - the inputs the workspace file names.
   * @param commit - the one commit in the window.
   * @param isCountPassed - whether rung 3 passed.
   * @returns why the pairing does not hold, or `null` when it does.
   */
  private async findPairingProblem(
    request: IAdoptionInputPinningRequest,
    paths: IConfigWorkspacePaths,
    commit: IDatedCommit,
    isCountPassed: boolean,
  ): Promise<string | null> {
    const { candidate, configRepositoryPath } = request;
    const name = this.shorten(commit.commit);
    if (candidate === null || configRepositoryPath === null) {
      return `commit ${name} is the one change before G0, but rung 3 cannot pass without --spec and --config`;
    }
    const { pathHistory } = this.parts.gitRepositoryService;
    const pairs: readonly IBlobPairing[] = [
      { path: paths.configPath, blobId: candidate.configBlobId, flag: '--config' },
      ...(paths.specPath === null || candidate.specBlobId === null
        ? []
        : [{ path: paths.specPath, blobId: candidate.specBlobId, flag: '--spec' }]),
    ];
    for (const { path, blobId, flag } of pairs) {
      if ((await pathHistory.readBlobId(configRepositoryPath, commit.commit, path)) !== blobId) {
        return `commit ${name}'s ${path} differs from ${flag}`;
      }
    }
    return isCountPassed
      ? null
      : `commit ${name} is the one change before G0, but rung 3 did not pass`;
  }

  /**
   * Reads the config repository's workspace file at `HEAD`.
   *
   * @param configRepositoryPath - the config repository.
   * @returns the inputs it names, from the repository root; `null` when there is no such file, it is
   *   not a JSON object, it names no `stainless_config`, or that path leaves the repository.
   */
  private async readWorkspacePaths(
    configRepositoryPath: string,
  ): Promise<IConfigWorkspacePaths | null> {
    const { history, pathHistory } = this.parts.gitRepositoryService;
    for (const workspaceFile of configWorkspaceFiles) {
      // The pinned blob lookup runs first, so a path that is not itself a repository is refused
      // before any read could fall through to a repository above it.
      if ((await pathHistory.readBlobId(configRepositoryPath, 'HEAD', workspaceFile)) === null) {
        continue;
      }
      const text = await history.readFileAt(configRepositoryPath, 'HEAD', workspaceFile);
      if (text !== null) {
        return this.toWorkspacePaths(workspaceFile, text);
      }
    }
    return null;
  }

  /**
   * Resolves a workspace file's `stainless_config` and `openapi_spec` against its directory.
   *
   * @param workspaceFile - the file's path from the repository root.
   * @param text - its contents.
   * @returns the paths, or `null` as {@link readWorkspacePaths} says.
   */
  private toWorkspacePaths(workspaceFile: string, text: string): IConfigWorkspacePaths | null {
    let document: JsonValue = null;
    try {
      document = JSON.parse(text) as JsonValue;
    } catch {
      return null;
    }
    if (!isJsonObject(document)) {
      return null;
    }
    const configPath = this.resolveWorkspaceEntry(workspaceFile, document.stainless_config);
    return configPath === null
      ? null
      : {
          workspaceFile,
          configPath,
          specPath: this.resolveWorkspaceEntry(workspaceFile, document.openapi_spec),
        };
  }

  /**
   * Resolves one workspace path, which is relative to the workspace file (S14).
   *
   * @param workspaceFile - the file's path from the repository root.
   * @param value - the entry's value.
   * @returns the POSIX path from the repository root; `null` when the entry is not a string or
   *   leaves the repository.
   */
  private resolveWorkspaceEntry(
    workspaceFile: string,
    value: JsonValue | undefined,
  ): string | null {
    if (typeof value !== 'string') {
      return null;
    }
    const path = posix.normalize(posix.join(posix.dirname(workspaceFile), value));
    return path.startsWith('..') ? null : path;
  }

  /** Rung 4's trace line. */
  private toResult(outcome: AdoptionRungOutcome, detail: string): IRungResult {
    return { rung: 4, outcome, detail };
  }

  /** The leading characters that name a commit. */
  private shorten(commit: string): string {
    return commit.slice(0, shortHashLength);
  }
}
