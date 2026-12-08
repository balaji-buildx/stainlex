import type { IConflictResolution } from '../interfaces/i-conflict-resolution.js';
import type { IConflictResolver } from '../interfaces/i-conflict-resolver.js';
import type { IConflictedFile } from '../interfaces/i-conflicted-file.js';
import type { GitCommandService } from './git-command.service.js';

/** The file modes a settled file may have: a regular file, executable or not. */
const regularFileModes: ReadonlySet<string> = new Set(['100644', '100755']);

/** One line of `git ls-files -u`: the mode, the blob and the stage, then a tab and the path. */
const unmergedEntryPattern = /^(\d{6}) ([0-9a-f]+) ([123])\t(.+)$/su;

/** What UTF-8 decoding puts in place of a byte sequence that is not UTF-8. */
const replacementCharacter = '�';

/**
 * Reads the files a cherry-pick left unmerged in a scratch worktree, and stages what a resolver
 * settles them to (F37's merge chain, the AST merge). It never touches the user's checkout.
 *
 * @remarks
 * A file is offered to the resolver only when all three versions exist with one regular-file mode,
 * and each decodes as UTF-8 within the file limit; anything else (an add/add, a delete, a symlink,
 * a submodule, a binary or a too-long file) leaves the whole pick for review. A settled file is
 * written to the object store unfiltered and staged with its mode, so line endings and the
 * executable bit are what the versions had (P5).
 */
export class GitConflictService {
  /**
   * @param commands - runs each git command, isolated.
   */
  constructor(private readonly commands: GitCommandService) {}

  /**
   * Lists the files a merge left unmerged in a worktree.
   *
   * @param worktreeDirectory - the worktree.
   * @returns their repo-relative paths, sorted; empty when there is none.
   */
  listUnmergedPaths(worktreeDirectory: string): Promise<readonly string[]> {
    return this.listPaths(worktreeDirectory, ['--diff-filter=U']);
  }

  /**
   * Lists the files the commit at a worktree's `HEAD` changed against its first parent: the paths a
   * pick that failed post-merge vetting sends to review (F37).
   *
   * @param worktreeDirectory - the worktree, with the pick committed at `HEAD`.
   * @returns their repo-relative paths, sorted; empty for an empty pick.
   */
  listChangedPaths(worktreeDirectory: string): Promise<readonly string[]> {
    return this.listPaths(worktreeDirectory, ['HEAD^', 'HEAD']);
  }

  /**
   * Lists the paths `git diff --name-only -z` prints in a worktree.
   *
   * @param worktreeDirectory - the worktree.
   * @param diffArguments - what the diff compares or filters.
   * @returns the repo-relative paths, sorted.
   */
  private async listPaths(
    worktreeDirectory: string,
    diffArguments: readonly string[],
  ): Promise<readonly string[]> {
    const printed = await this.commands.readSucceeding(worktreeDirectory, [
      'diff',
      '--name-only',
      '-z',
      ...diffArguments,
    ]);
    return printed
      .split('\0')
      .filter((path) => path !== '')
      .sort();
  }

  /**
   * Lets a resolver settle every unmerged file of a pick, and stages the result.
   *
   * @param worktreeDirectory - the scratch worktree the pick conflicted in.
   * @param paths - the unmerged paths.
   * @param resolver - the resolver, or `null` to settle nothing.
   * @returns the resolution when every file was settled and staged, so the pick may be committed;
   *   `null` leaves the index unmerged as git left it.
   */
  async settle(
    worktreeDirectory: string,
    paths: readonly string[],
    resolver: IConflictResolver | null,
  ): Promise<IConflictResolution | null> {
    if (resolver === null || !paths.every((path) => resolver.canResolve(path))) {
      return null;
    }
    const files = await this.readConflictedFiles(worktreeDirectory, paths);
    const resolution =
      files === null
        ? null
        : await resolver.resolve({ checkoutDirectory: worktreeDirectory, files });
    const isStaged =
      files !== null &&
      resolution !== null &&
      (await this.stageFiles(worktreeDirectory, files, resolution.mergedByPath));
    return isStaged ? resolution : null;
  }

  /**
   * Stages every settled file, replacing its three versions.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param files - the unmerged files.
   * @param mergedByPath - each file's settled text, by path.
   * @returns whether every file had a settled text and nothing is left unmerged; nothing is staged
   *   when a file has no text.
   */
  private async stageFiles(
    worktreeDirectory: string,
    files: readonly IConflictedFile[],
    mergedByPath: ReadonlyMap<string, string>,
  ): Promise<boolean> {
    if (!files.every(({ path }) => mergedByPath.has(path))) {
      return false;
    }
    for (const file of files) {
      await this.stageFile(worktreeDirectory, file, mergedByPath.get(file.path) ?? '');
    }
    return (await this.listUnmergedPaths(worktreeDirectory)).length === 0;
  }

  /**
   * Reads each unmerged file in its three versions from the index.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param paths - the unmerged paths.
   * @returns the files, in path order; `null` when any lacks a version, its versions' modes differ
   *   or are not a regular file's, or a version is not UTF-8 text within the file limit.
   */
  private async readConflictedFiles(
    worktreeDirectory: string,
    paths: readonly string[],
  ): Promise<IConflictedFile[] | null> {
    const printed = await this.commands.readSucceeding(worktreeDirectory, ['ls-files', '-u', '-z']);
    const entries = printed
      .split('\0')
      .map((line) => unmergedEntryPattern.exec(line))
      .filter((match) => match !== null);
    const files = await Promise.all(
      paths.map((path) =>
        this.readConflictedFile(
          worktreeDirectory,
          path,
          entries.filter((match) => match[4] === path),
        ),
      ),
    );
    return files.every((file) => file !== null) ? files : null;
  }

  /**
   * Reads one unmerged file in its three versions.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param path - the file's path.
   * @param stages - its `git ls-files -u` entries.
   * @returns the file; `null` when it lacks a version, its versions' modes differ or are not a
   *   regular file's, or a version is not UTF-8 text within the file limit.
   */
  private async readConflictedFile(
    worktreeDirectory: string,
    path: string,
    stages: readonly RegExpExecArray[],
  ): Promise<IConflictedFile | null> {
    const modes = new Set(stages.map((match) => match[1]));
    const [mode] = modes;
    if (
      stages.length !== 3 ||
      modes.size !== 1 ||
      mode === undefined ||
      !regularFileModes.has(mode)
    ) {
      return null;
    }
    const [base, ours, theirs] = await Promise.all(
      ['1', '2', '3'].map((stage) => {
        const blob = stages.find((match) => match[3] === stage)?.[2];
        return blob === undefined ? Promise.resolve(null) : this.readBlob(worktreeDirectory, blob);
      }),
    );
    if (typeof base !== 'string' || typeof ours !== 'string' || typeof theirs !== 'string') {
      return null;
    }
    return { path, mode, base, ours, theirs };
  }

  /**
   * Reads a blob as UTF-8 text, whole.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param blob - the blob's hash.
   * @returns its text; `null` when it is longer than the file limit or is not UTF-8.
   */
  private async readBlob(worktreeDirectory: string, blob: string): Promise<string | null> {
    const gitArguments = ['cat-file', 'blob', blob];
    const outcome = await this.commands.readFile(worktreeDirectory, gitArguments, {});
    this.commands.assertSucceeded(worktreeDirectory, gitArguments, outcome);
    const isText = !outcome.isOutputCut && !outcome.stdout.includes(replacementCharacter);
    return isText ? outcome.stdout : null;
  }

  /**
   * Writes a settled file to the object store and stages it at stage 0, replacing its three
   * versions.
   *
   * @param worktreeDirectory - the scratch worktree.
   * @param file - the unmerged file, with its mode.
   * @param text - its settled text.
   */
  private async stageFile(
    worktreeDirectory: string,
    file: IConflictedFile,
    text: string,
  ): Promise<void> {
    const hashArguments = ['hash-object', '-w', '--no-filters', '--stdin'];
    const outcome = await this.commands.runGit(worktreeDirectory, hashArguments, {}, text);
    this.commands.assertSucceeded(worktreeDirectory, hashArguments, outcome);
    const blob = outcome.stdout.trim();
    await this.commands.runSucceeding(
      worktreeDirectory,
      ['update-index', '--cacheinfo', `${file.mode},${blob},${file.path}`],
      {},
    );
  }
}
