import type { IProcessRunner } from '@stainlex/writer-kit';

import { GitCommandService } from './git-command.service.js';

/** The suffix `git ls-remote` puts on a tag's peeled line: the commit an annotated tag points at. */
const peeledSuffix = '^{}';

/**
 * The tag operations a release needs (F38): reading a tag on the remote and pushing a new one.
 *
 * @remarks
 * Nothing here forces (P5). A tag is pushed straight from a commit to `refs/tags/<tag>`, with no
 * `--force` and no `+` refspec, so a remote that already holds the tag at another commit refuses it
 * and git's own error surfaces. No local tag is made, so the user's repository gains no ref.
 */
export class GitTagService {
  /** Runs each git command, isolated and with the fixed options. */
  private readonly commands: GitCommandService;

  /**
   * @param runner - runs each git command.
   * @param gitExecutable - the git to run: `git` from `PATH`, or an absolute path.
   */
  constructor(runner: IProcessRunner, gitExecutable: string) {
    this.commands = new GitCommandService(runner, gitExecutable);
  }

  /**
   * Finds the commit a tag points at on a remote.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param tag - the tag's name, without `refs/tags/`.
   * @returns the commit, an annotated tag followed to the commit it tags; `null` when the remote
   *   has no such tag.
   * @throws GitCommandFailedException when git cannot reach the remote.
   */
  async findRemoteTagCommit(
    repositoryPath: string,
    remote: string,
    tag: string,
  ): Promise<string | null> {
    const ref = `refs/tags/${tag}`;
    const listing = await this.commands.readSucceeding(repositoryPath, [
      'ls-remote',
      '--tags',
      remote,
      ref,
      `${ref}${peeledSuffix}`,
    ]);
    const lines = listing.split('\n').filter((line) => line !== '');
    const peeled = lines.find((line) => line.endsWith(`${ref}${peeledSuffix}`));
    const plain = lines.find((line) => line.endsWith(`\t${ref}`));
    const [commit] = (peeled ?? plain ?? '').split('\t');
    return commit === undefined || commit === '' ? null : commit;
  }

  /**
   * Pushes a new tag to a remote, at a commit.
   *
   * @param repositoryPath - the repository's working directory.
   * @param remote - the remote's name.
   * @param tag - the tag's name, without `refs/tags/`.
   * @param commit - the full hash the tag points at; the repository must hold it.
   * @returns once the remote holds the tag.
   * @throws GitCommandFailedException when the push fails, including a remote that holds the tag at
   *   another commit.
   */
  async pushTag(
    repositoryPath: string,
    remote: string,
    tag: string,
    commit: string,
  ): Promise<void> {
    await this.commands.runSucceeding(
      repositoryPath,
      ['push', remote, `${commit}:refs/tags/${tag}`],
      {},
    );
  }
}
