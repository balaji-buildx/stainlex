import { cp, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';

import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  configHashTrailerKey,
  examplesDirectory,
  generatedCommitText,
  generatorTrailerKey,
  specHashTrailerKey,
} from '../constants/generated-commit.constant.js';
import { KeepFilePathInvalidException } from '../exceptions/keep-file-path-invalid.exception.js';
import type { IGeneratedCommitRequest } from '../interfaces/i-generated-commit-request.js';
import type { IGitTrailer } from '../interfaces/i-git-trailer.js';
import type { GitRepositoryService } from './git-repository.service.js';

/**
 * Makes the commit on the `generated` branch (F37): the generator's output, with the paths the user
 * keeps carried forward from the branch's previous tree, and trailers recording what it was built from.
 */
export class GeneratedCommitService {
  /**
   * @param git - reads the branch and makes the commit.
   */
  constructor(private readonly git: GitRepositoryService) {}

  /**
   * Commits one build's output on the generated branch.
   *
   * @param request - the branch, the output, the keep_files and the trailer values.
   * @param collector - receives one `Repo/KeepFileKept` note per path carried forward.
   * @returns the new commit, or `null` when the branch's tip already records the same spec hash,
   *   config hash and generator version (nothing is committed and no note is raised).
   * @throws KeepFilePathInvalidException when a `keep_files` path is absolute, climbs out with `..`
   *   or is inside `.git`.
   * @throws RevisionNotFoundException when the repository has no such branch.
   * @throws GitCommandFailedException when the branch is checked out or git cannot run.
   * @remarks
   * Trailer values come only from the request, never from the clock (P3), so the same inputs give
   * the same commit. `examples/` is protected like a `keep_files` path (F37). A protected path that
   * the previous tree lacks is not invented: the generator's own output for it stays.
   */
  async commit(
    request: IGeneratedCommitRequest,
    collector: DiagnosticCollector,
  ): Promise<string | null> {
    const protectedPaths = this.resolveProtectedPaths(request.keepFiles);
    const trailers = this.buildTrailers(request);
    const tipRevision = `refs/heads/${request.branch}`;
    const tipTrailers = await this.git.readTrailers(request.repositoryPath, tipRevision);
    if (this.recordsSameInputs(tipTrailers, trailers)) {
      return null;
    }
    const scratchRoot = await mkdtemp(join(tmpdir(), 'stainlex-generated-commit-'));
    try {
      const stagedTree = join(scratchRoot, 'staged');
      await this.stageTree(request, protectedPaths, scratchRoot, collector);
      return await this.git.commitTree(request.repositoryPath, request.branch, stagedTree, {
        text: generatedCommitText,
        trailers,
      });
    } finally {
      await rm(scratchRoot, { recursive: true, force: true });
    }
  }

  /**
   * Copies the generator's output to `<scratchRoot>/staged`, then carries the protected paths
   * forward from the branch's previous tree, read into `<scratchRoot>/previous`.
   *
   * @param request - the build's request.
   * @param protectedPaths - the validated keep_files and `examples/`.
   * @param scratchRoot - an empty directory this call may fill.
   * @param collector - receives one note per path carried forward.
   * @returns once `<scratchRoot>/staged` holds the commit's tree.
   */
  private async stageTree(
    request: IGeneratedCommitRequest,
    protectedPaths: readonly string[],
    scratchRoot: string,
    collector: DiagnosticCollector,
  ): Promise<void> {
    const previousTree = join(scratchRoot, 'previous');
    const stagedTree = join(scratchRoot, 'staged');
    await this.git.archiveRevision(
      request.repositoryPath,
      `refs/heads/${request.branch}`,
      previousTree,
    );
    await cp(request.treeDirectory, stagedTree, { recursive: true });
    for (const path of protectedPaths) {
      if (await this.carryForward(previousTree, stagedTree, path)) {
        this.raiseKept(collector, request.target, path);
      }
    }
  }

  /**
   * Validates the keep_files paths and adds `examples/`.
   *
   * @param keepFiles - the paths as the config wrote them.
   * @returns the normalised, de-duplicated paths in sorted order.
   * @throws KeepFilePathInvalidException for a path that is not plain and repo-relative.
   */
  private resolveProtectedPaths(keepFiles: readonly string[]): readonly string[] {
    const normalised = keepFiles.map((keepFile) => {
      const path = posix.normalize(keepFile.replaceAll('\\', '/')).replace(/\/$/, '');
      const [firstSegment] = path.split('/');
      const isEscaping = path === '..' || path.startsWith('../') || path === '.';
      if (
        path.startsWith('/') ||
        /^[A-Za-z]:/.test(path) ||
        isEscaping ||
        firstSegment === '.git'
      ) {
        throw new KeepFilePathInvalidException(keepFile);
      }
      return path;
    });
    return [...new Set([...normalised, examplesDirectory])].sort();
  }

  /**
   * Builds the three trailers, in the order they are written.
   *
   * @param request - holds the generator version and the two hashes.
   * @returns the generator, spec hash and config hash trailers.
   */
  private buildTrailers(request: IGeneratedCommitRequest): readonly IGitTrailer[] {
    return [
      { key: generatorTrailerKey, value: request.generatorVersion },
      { key: specHashTrailerKey, value: request.specHash },
      { key: configHashTrailerKey, value: request.configHash },
    ];
  }

  /**
   * Tells whether the tip already records exactly these three values.
   *
   * @param tipTrailers - the trailers on the branch's tip.
   * @param wanted - the trailers this build would write.
   * @returns whether every wanted trailer is on the tip with the same value.
   */
  private recordsSameInputs(
    tipTrailers: readonly IGitTrailer[],
    wanted: readonly IGitTrailer[],
  ): boolean {
    return wanted.every((trailer) =>
      tipTrailers.some((tip) => tip.key === trailer.key && tip.value === trailer.value),
    );
  }

  /**
   * Replaces what the generator wrote at a path with the previous tree's copy.
   *
   * @param previousTree - the branch's previous tree.
   * @param stagedTree - the generator's output, which becomes the commit's tree.
   * @param path - the protected path, a file or a directory.
   * @returns whether the previous tree had it, and so it was carried forward.
   */
  private async carryForward(
    previousTree: string,
    stagedTree: string,
    path: string,
  ): Promise<boolean> {
    const previousPath = join(previousTree, path);
    if ((await stat(previousPath).catch(() => null)) === null) {
      return false;
    }
    const stagedPath = join(stagedTree, path);
    await rm(stagedPath, { recursive: true, force: true });
    await cp(previousPath, stagedPath, { recursive: true });
    return true;
  }

  /**
   * Raises the note that a path was kept.
   *
   * @param collector - receives the note.
   * @param target - the output kind the path belongs to.
   * @param path - the kept path.
   */
  private raiseKept(collector: DiagnosticCollector, target: string, path: string): void {
    collector.add({
      code: 'Repo/KeepFileKept',
      severity: DiagnosticSeverity.note,
      message: `Kept '${path}' from the previous generated commit: regeneration never deletes or overwrites it.`,
      location: { spec: null, config: null, surface: null },
      target,
      fix: null,
    });
  }
}
