import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { patchIdBatchSize } from '../constants/custom-code-invariant.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import type { IHunkFingerprint } from '../interfaces/i-hunk-fingerprint.js';
import type { GitCommandService } from './git-command.service.js';

/** The start of a file's section in a diff. */
const fileHeaderPrefix = 'diff --git ';

/** The start of a hunk in a diff. */
const hunkHeaderPrefix = '@@ ';

/** One hunk, or one hunkless change, with the file header it needs to be read as a patch. */
interface IPatchPiece {
  readonly path: string;
  readonly text: string;
  readonly hasHunk: boolean;
}

/**
 * Reduces the difference between two commits to one fingerprint per hunk, so the custom-code
 * invariant can compare changes made on top of different generated code.
 */
export class GitPatchService {
  /**
   * @param commands - runs each git command.
   */
  constructor(private readonly commands: GitCommandService) {}

  /**
   * Fingerprints every hunk of `git diff <from> <to>`.
   *
   * @param repositoryPath - the repository's working directory.
   * @param from - the older commit.
   * @param to - the newer commit.
   * @param excludedPaths - repo-relative paths left out of the diff, each taken literally.
   * @returns one fingerprint per hunk, in diff order: a zero-context diff, no rename detection, no
   *   external diff or textconv, with each hunk's `git patch-id --stable`. A change with no hunk
   *   (a binary file, a mode change) is a hash of its change with the pre-image blob left out.
   * @throws GitCommandFailedException when git cannot run or `patch-id` prints less than was asked.
   */
  async fingerprintHunks(
    repositoryPath: string,
    from: string,
    to: string,
    excludedPaths: readonly string[],
  ): Promise<readonly IHunkFingerprint[]> {
    const directory = await mkdtemp(join(tmpdir(), 'stainlex-git-patch-'));
    try {
      const patchFile = join(directory, 'changes.patch');
      await this.commands.runSucceeding(
        repositoryPath,
        [
          '-c',
          'core.quotePath=false',
          'diff',
          '--no-ext-diff',
          '--no-textconv',
          '--no-color',
          '--no-renames',
          '--unified=0',
          '--src-prefix=a/',
          '--dst-prefix=b/',
          `--output=${patchFile}`,
          from,
          to,
          '--',
          '.',
          ...excludedPaths.map((path) => `:(exclude,literal)${path}`),
        ],
        {},
      );
      const pieces = this.splitIntoPieces(await readFile(patchFile, 'utf8'));
      const patchIds = await this.readPatchIds(
        repositoryPath,
        pieces.filter((piece) => piece.hasHunk),
      );
      let nextPatchId = 0;
      return pieces.map((piece) => {
        if (!piece.hasHunk) {
          return { path: piece.path, patchId: this.hashChange(piece.text) };
        }
        nextPatchId += 1;
        return { path: piece.path, patchId: patchIds[nextPatchId - 1] ?? '' };
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  /**
   * Cuts a diff into one piece per hunk, each with its file's header lines.
   *
   * @param patch - the diff text.
   * @returns the pieces in order; a file section with no hunk is one piece.
   */
  private splitIntoPieces(patch: string): readonly IPatchPiece[] {
    return patch
      .split(`\n${fileHeaderPrefix}`)
      .map((section, index) => (index === 0 ? section : `${fileHeaderPrefix}${section}`))
      .filter((section) => section !== '')
      .flatMap((section) => this.splitSection(section));
  }

  /**
   * Cuts one file's section of a diff into a piece per hunk.
   *
   * @param section - the section, from its `diff --git` line.
   * @returns a piece per hunk, each with the section's header lines; one piece when it has no hunk.
   */
  private splitSection(section: string): readonly IPatchPiece[] {
    const lines = section.split('\n');
    const path = this.readPath(lines[0] ?? '');
    const firstHunk = lines.findIndex((line) => line.startsWith(hunkHeaderPrefix));
    if (firstHunk === -1) {
      return [{ path, text: `${section}\n`, hasHunk: false }];
    }
    const header = lines.slice(0, firstHunk);
    const hunks: string[][] = [];
    for (const line of lines.slice(firstHunk)) {
      if (line.startsWith(hunkHeaderPrefix)) {
        hunks.push([]);
      }
      hunks.at(-1)?.push(line);
    }
    return hunks.map((hunk) => ({ path, text: [...header, ...hunk].join('\n'), hasHunk: true }));
  }

  /**
   * Reads the path from a `diff --git a/<path> b/<path>` line. With rename detection off both
   * sides name the same path, so the line is two equal halves around one space.
   *
   * @param headerLine - the line.
   * @returns the path; a path git quoted keeps its escapes and loses its quotes.
   */
  private readPath(headerLine: string): string {
    const names = headerLine.slice(fileHeaderPrefix.length);
    const half = names.slice(0, (names.length - 1) / 2);
    return half.startsWith('"') ? half.slice(3, -1) : half.slice(2);
  }

  /**
   * Runs `git patch-id --stable` over pieces, each introduced by a made-up `commit` line that
   * names it, so one process prints one id per piece.
   *
   * @param repositoryPath - the repository's working directory.
   * @param pieces - the pieces, in order.
   * @returns their patch-ids, in the same order.
   * @throws GitCommandFailedException when git fails or prints an id for fewer pieces than given.
   */
  private async readPatchIds(
    repositoryPath: string,
    pieces: readonly IPatchPiece[],
  ): Promise<readonly string[]> {
    const patchIds: string[] = [];
    for (let start = 0; start < pieces.length; start += patchIdBatchSize) {
      const batch = pieces.slice(start, start + patchIdBatchSize);
      const input = batch
        .map(
          (piece, index) => `commit ${(index + 1).toString(16).padStart(40, '0')}\n${piece.text}\n`,
        )
        .join('');
      const gitArguments = ['patch-id', '--stable'];
      const outcome = await this.commands.runGit(repositoryPath, gitArguments, {}, input);
      this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
      const ids = outcome.stdout
        .split(/\r?\n/)
        .filter((line) => line !== '')
        .map((line) => line.split(' ')[0] ?? '');
      if (ids.length !== batch.length) {
        throw new GitCommandFailedException(
          repositoryPath,
          gitArguments,
          `it printed ${String(ids.length)} ids for ${String(batch.length)} hunks`,
        );
      }
      patchIds.push(...ids);
    }
    return patchIds;
  }

  /**
   * Hashes a change that has no hunk, leaving the pre-image blob out of the `index` line, so the
   * same change made on top of different generated content hashes the same.
   *
   * @param text - the file's section of the diff.
   * @returns a SHA-1 hex digest.
   */
  private hashChange(text: string): string {
    const withoutPreImage = text.replace(/^index [0-9a-f]+\.\.([0-9a-f]+)/m, 'index $1');
    return createHash('sha1').update(withoutPreImage).digest('hex');
  }
}
