import { posix } from 'node:path';

import { isJsonObject, type JsonValue } from '@stainlex/config';

import { configWorkspaceFiles } from '../constants/adoption-input-pinning.constant.js';
import { shortHashLength } from '../constants/adoption-layout.constant.js';
import { AdoptionRungOutcome } from '../enums/adoption-rung-outcome.enum.js';
import type { IAdoptionDatePairingParts } from '../interfaces/i-adoption-date-pairing-parts.js';
import type { IAdoptionInputPinningRequest } from '../interfaces/i-adoption-input-pinning-request.js';
import type { IAdoptionLayout } from '../interfaces/i-adoption-layout.js';
import type { IBlobPairing } from '../interfaces/i-blob-pairing.js';
import type { IConfigRevision } from '../interfaces/i-config-revision.js';
import type { IConfigWindow } from '../interfaces/i-config-window.js';
import type { IConfigWorkspacePaths } from '../interfaces/i-config-workspace-paths.js';
import type { IGeneratedTipWindow } from '../interfaces/i-generated-tip-window.js';
import type { IPairedConfigCommit } from '../interfaces/i-paired-config-commit.js';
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
 *   since rung 3 can only count the candidate. Without `--spec` and `--config`, the caller measures
 *   the one commit ({@link findPairedCommit}) as the candidate itself (task 620), so its blobs are
 *   that commit's by construction.
 * - UNCONFIRMED, stainlex's own choices: the workspace file is read at the config repository's
 *   `HEAD`, as copied into the scratch clone; G0's first parent is the generated commit before it, and a root G0 has no lower bound;
 *   the window is on committer time, inclusive at G0; the rung runs for any hash-less layout given
 *   `--config-repo`, not only the stlc variant the design names, since a date pairing never pins
 *   and a plain repo's config repository dates its inputs the same way.
 * - Everything is read in `adopt`'s scratch clone, which holds the SDK repository's refs and a copy
 *   of the config repository's `HEAD`, through `GitRepositoryService`; neither user repository is
 *   read in place.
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
    if (!this.isHashless(request.layout)) {
      return this.toResult(
        AdoptionRungOutcome.skipped,
        "G0's .stats.yml has hashes; rung 4 is for a hash-less repo",
      );
    }
    if (request.configRevision === null) {
      return this.toResult(AdoptionRungOutcome.skipped, 'no --config-repo');
    }
    const window = await this.readConfigWindow(request, request.configRevision);
    if (window === null) {
      return this.toResult(
        AdoptionRungOutcome.failed,
        `the config repository has no workspace file (${configWorkspaceFiles.join(' or ')}) naming stainless_config`,
      );
    }
    const { paths, commits, generatedTip } = window;
    const [commit] = commits;
    if (commit === undefined || commits.length > 1) {
      return this.toResult(
        AdoptionRungOutcome.failed,
        `${String(commits.length)} config-repo commits change ${paths.configPath} or ${paths.specPath ?? 'no spec'} between the generated commit before G0 and G0 (${this.shorten(generatedTip.commit)}); exactly one is allowed`,
      );
    }
    const problem = await this.findPairingProblem(request, { commit, paths }, isCountPassed);
    if (problem !== null) {
      return this.toResult(AdoptionRungOutcome.failed, problem);
    }
    return this.toResult(
      AdoptionRungOutcome.datePaired,
      `config-repo commit ${this.shorten(commit.commit)} (${new Date(commit.committedAtSeconds * 1000).toISOString()}) is the one change before G0: date-paired`,
    );
  }

  /**
   * Tells whether rung 4 applies to a layout: G0's `.stats.yml` has neither hash.
   *
   * @param layout - the layout.
   * @returns whether the repository is hash-less.
   */
  isHashless(layout: IAdoptionLayout): boolean {
    const { stats } = layout;
    return stats === null || (stats.configHash === null && stats.openapiSpecHash === null);
  }

  /**
   * Finds the one config-repo commit in G0's window, so the caller can measure that commit as the
   * candidate when `--spec` and `--config` were not given (task 620, hand-off 1).
   *
   * @param request - the repository, its layout and the config repository's copy.
   * @returns the commit and the inputs its workspace file names; `null` when the repository has
   *   hashes, no config repository was given, its workspace file names no config, or the window
   *   holds no commit or more than one.
   * @throws GitCommandFailedException when git cannot read the scratch clone.
   */
  async findPairedCommit(
    request: IAdoptionInputPinningRequest,
  ): Promise<IPairedConfigCommit | null> {
    if (!this.isHashless(request.layout) || request.configRevision === null) {
      return null;
    }
    const window = await this.readConfigWindow(request, request.configRevision);
    const [commit] = window?.commits ?? [];
    return window === null || commit === undefined || window.commits.length > 1
      ? null
      : { commit, paths: window.paths };
  }

  /**
   * Reads the workspace file's inputs and the config commits that changed them in G0's window.
   *
   * @param request - the repository and its layout.
   * @param configRevision - where the config repository's history is read.
   * @returns the inputs, the commits and G0; `null` when there is no usable workspace file.
   */
  private async readConfigWindow(
    request: IAdoptionInputPinningRequest,
    configRevision: IConfigRevision,
  ): Promise<IConfigWindow | null> {
    const paths = await this.readWorkspacePaths(configRevision);
    if (paths === null) {
      return null;
    }
    const window = await this.readWindow(request.repositoryPath, request.layout.generatedRef);
    const commits = await this.parts.gitRepositoryService.pathHistory.listCommitsChanging(
      configRevision.repositoryPath,
      configRevision.revision,
      [paths.configPath, ...(paths.specPath === null ? [] : [paths.specPath])],
      {
        afterSeconds: window.parent?.committedAtSeconds ?? null,
        untilSeconds: window.tip.committedAtSeconds,
      },
    );
    return { paths, commits, generatedTip: window.tip };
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
   * @param request - the candidate and the config repository's copy.
   * @param pairedCommit - the one commit in the window and the inputs the workspace file names.
   * @param isCountPassed - whether rung 3 passed.
   * @returns why the pairing does not hold, or `null` when it does.
   */
  private async findPairingProblem(
    request: IAdoptionInputPinningRequest,
    pairedCommit: IPairedConfigCommit,
    isCountPassed: boolean,
  ): Promise<string | null> {
    const { candidate, configRevision } = request;
    const { commit, paths } = pairedCommit;
    const name = this.shorten(commit.commit);
    if (candidate === null || configRevision === null) {
      return `commit ${name} is the one change before G0, but no candidate loaded (from --spec and --config, or from the commit itself), so rung 3 cannot count it`;
    }
    const { pathHistory } = this.parts.gitRepositoryService;
    const pairs: readonly IBlobPairing[] = [
      { path: paths.configPath, blobId: candidate.configBlobId, flag: 'the candidate config' },
      ...(paths.specPath === null || candidate.specBlobId === null
        ? []
        : [{ path: paths.specPath, blobId: candidate.specBlobId, flag: 'the candidate spec' }]),
    ];
    for (const { path, blobId, flag } of pairs) {
      const pairedBlobId = await pathHistory.readBlobId(
        configRevision.repositoryPath,
        commit.commit,
        path,
      );
      if (pairedBlobId !== blobId) {
        return `commit ${name}'s ${path} differs from ${flag}`;
      }
    }
    return isCountPassed
      ? null
      : `commit ${name} is the one change before G0, but rung 3 did not pass`;
  }

  /**
   * Reads the config repository's workspace file at the copied `HEAD`.
   *
   * @param configRevision - the scratch clone and the copy's ref.
   * @returns the inputs it names, from the repository root; `null` when there is no such file, it is
   *   not a JSON object, it names no `stainless_config`, or that path leaves the repository.
   */
  private async readWorkspacePaths(
    configRevision: IConfigRevision,
  ): Promise<IConfigWorkspacePaths | null> {
    const { history, pathHistory } = this.parts.gitRepositoryService;
    const { repositoryPath, revision } = configRevision;
    for (const workspaceFile of configWorkspaceFiles) {
      // The pinned blob lookup runs first, so a path that is not itself a repository is refused
      // before any read could fall through to a repository above it.
      if ((await pathHistory.readBlobId(repositoryPath, revision, workspaceFile)) === null) {
        continue;
      }
      const text = await history.readFileAt(repositoryPath, revision, workspaceFile);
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
    return path === '..' || path.startsWith('../') ? null : path;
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
