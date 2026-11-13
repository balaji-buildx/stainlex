import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { patchIdBatchSize } from '../constants/custom-code-invariant.constant.js';
import { GitCommandFailedException } from '../exceptions/git-command-failed.exception.js';
import type { IHunkFingerprint } from '../interfaces/i-hunk-fingerprint.js';
import type { IHunkRange } from '../interfaces/i-hunk-range.js';
import type { IPatchPiece } from '../interfaces/i-patch-piece.js';
import type { GitCommandService } from './git-command.service.js';

/** The start of a file's section in a diff. */
const fileHeaderPrefix = 'diff --git ';

/** The start of a hunk in a diff. */
const hunkHeaderPrefix = '@@ ';

/** The older-side range in a hunk's `@@ -start[,lines] +... @@` line. */
const hunkRangePattern = /^@@ -(\d+)(?:,(\d+))? /;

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
   * @returns one fingerprint per hunk, in no particular order: a zero-context diff, no rename
   *   detection, no external diff or textconv, with each hunk's `git patch-id --stable` and its
   *   older-side range. A change with no hunk (a binary file, a mode change) is a hash of its change
   *   with the pre-image blob left out, and covers the whole file. Whitespace-only differences,
   *   binary changes compared by post-image blob, and a hunk moved within its file are
   *   not told apart: stainlex-own, UNCONFIRMED against Stainless. The diff is read byte for byte
   *   (as `latin1`, one character per byte), never decoded as UTF-8, so two different bytes that
   *   are not valid UTF-8 never fingerprint the same (ON-59, P5).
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
      const pieces = this.splitIntoPieces(await readFile(patchFile, 'latin1'));
      const hunkless = pieces
        .filter((piece) => piece.oldRange === null)
        .map((piece) => ({
          path: piece.path,
          patchId: this.hashChange(piece.text),
          oldRange: null,
        }));
      const hunks = await this.fingerprintWithPatchId(
        repositoryPath,
        pieces.filter((piece) => piece.oldRange !== null),
      );
      return [...hunkless, ...hunks];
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
      return [{ path, text: `${section}\n`, oldRange: null }];
    }
    const header = lines.slice(0, firstHunk);
    const hunks: string[][] = [];
    for (const line of lines.slice(firstHunk)) {
      if (line.startsWith(hunkHeaderPrefix)) {
        hunks.push([]);
      }
      hunks.at(-1)?.push(line);
    }
    return hunks.map((hunk) => ({
      path,
      text: [...header, ...hunk].join('\n'),
      oldRange: this.readOldRange(hunk[0] ?? ''),
    }));
  }

  /**
   * Reads the older-side range from a hunk's `@@` line.
   *
   * @param hunkHeader - the `@@ -start[,lines] +start[,lines] @@` line.
   * @returns the range; a missing line count means one line.
   */
  private readOldRange(hunkHeader: string): IHunkRange {
    const [, start = '0', lines = '1'] = hunkRangePattern.exec(hunkHeader) ?? [];
    return { start: Number(start), lines: Number(lines) };
  }

  /**
   * Reads the path from a `diff --git a/<path> b/<path>` line. With rename detection off both
   * sides name the same path, so the line is two equal halves around one space.
   *
   * @param headerLine - the line.
   * @returns the path, decoded from the diff's bytes as UTF-8; a path git quoted keeps its escapes
   *   and loses its quotes.
   */
  private readPath(headerLine: string): string {
    const names = headerLine.slice(fileHeaderPrefix.length);
    const half = names.slice(0, (names.length - 1) / 2);
    const path = half.startsWith('"') ? half.slice(3, -1) : half.slice(2);
    return Buffer.from(path, 'latin1').toString('utf8');
  }

  /**
   * Fingerprints hunk pieces with `git patch-id --stable`, a batch per process.
   *
   * @param repositoryPath - the repository's working directory.
   * @param pieces - the hunk pieces.
   * @returns one fingerprint per piece.
   * @throws GitCommandFailedException when git fails, names a piece it was not given, or prints
   *   other than one id per piece of a batch.
   */
  private async fingerprintWithPatchId(
    repositoryPath: string,
    pieces: readonly IPatchPiece[],
  ): Promise<readonly IHunkFingerprint[]> {
    const fingerprints: IHunkFingerprint[] = [];
    for (let start = 0; start < pieces.length; start += patchIdBatchSize) {
      const batch = pieces.slice(start, start + patchIdBatchSize);
      fingerprints.push(...(await this.fingerprintBatch(repositoryPath, batch)));
    }
    return fingerprints;
  }

  /**
   * Runs one `git patch-id --stable` over a batch, each piece introduced by a made-up `commit` line
   * that names it, and pairs each printed id with its piece by that name.
   *
   * @param repositoryPath - the repository's working directory.
   * @param batch - at most `patchIdBatchSize` hunk pieces.
   * @returns one fingerprint per piece.
   * @throws GitCommandFailedException when git fails, names a piece it was not given, or prints
   *   other than one id per piece: a missing id would silently drop a hunk from the comparison.
   */
  private async fingerprintBatch(
    repositoryPath: string,
    batch: readonly IPatchPiece[],
  ): Promise<readonly IHunkFingerprint[]> {
    const input = batch
      .map((piece, index) => `commit ${this.toCommitName(index)}\n${piece.text}\n`)
      .join('');
    const gitArguments = ['patch-id', '--stable'];
    const outcome = await this.commands.runGit(repositoryPath, gitArguments, {}, input);
    this.commands.assertSucceeded(repositoryPath, gitArguments, outcome);
    const printedLines = outcome.stdout.split(/\r?\n/).filter((printed) => printed !== '');
    const fingerprints = printedLines.map((line): IHunkFingerprint => {
      const [patchId = '', name = ''] = line.split(' ');
      const piece = batch[Number.parseInt(name, 16) - 1];
      if (piece === undefined) {
        throw new GitCommandFailedException(
          repositoryPath,
          gitArguments,
          `it printed an id for an unknown hunk: ${line}`,
        );
      }
      return { path: piece.path, patchId, oldRange: piece.oldRange };
    });
    if (fingerprints.length !== batch.length) {
      throw new GitCommandFailedException(
        repositoryPath,
        gitArguments,
        `it printed ${String(fingerprints.length)} ids for ${String(batch.length)} hunks`,
      );
    }
    return fingerprints;
  }

  /**
   * Names the piece at an index within a batch as a made-up 40-digit commit id (never all zeros,
   * which git reads as no commit).
   *
   * @param index - the piece's position in its batch.
   * @returns the id.
   */
  private toCommitName(index: number): string {
    return (index + 1).toString(16).padStart(40, '0');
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
