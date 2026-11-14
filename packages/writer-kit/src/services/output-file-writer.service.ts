import { dirname, join, posix, resolve } from 'node:path';

import { DomainException } from '@stainlex/diagnostics';

import { OutputPathNotOwnedException } from '../exceptions/output-path-not-owned.exception.js';
import { OutputWriteFailedException } from '../exceptions/output-write-failed.exception.js';
import type { IFileSystemEntry } from '../interfaces/i-file-system-entry.js';
import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { IPreparedOutput } from '../interfaces/i-prepared-output.js';
import type { IFileSystem } from '../ports/file-system.port.js';
import type { IRandom } from '../ports/random.port.js';

/** Radix and width of the random suffix that names the temporary and backup directories. */
const suffixRadix = 36;
const suffixLength = 8;

/** A Windows drive prefix such as `C:`, which `posix.isAbsolute` does not recognise. */
const windowsDrivePattern = /^[A-Za-z]:/;

/** The entry that makes a directory a Git repository or worktree: a directory, or a file. */
const gitEntryName = '.git';

/**
 * Commits a target's files to its `output_path` all at once, or not at all.
 *
 * @remarks
 * The files are written into a sibling `<output_path>.stainlex-tmp-<random>` directory and then
 * renamed over the output path, so a failure at any point leaves the previous output exactly as it
 * was and no partial directory behind ("a partial write when a target fails", architecture-v2).
 * The directory is a sibling so the rename stays on one volume, where it is atomic.
 *
 * The write is in two steps, `prepare` and then `commit` or `discard`, so the caller can run the
 * target's lint and test steps inside the prepared directory and replace the output path only when
 * they pass. `commit` first deletes anything those steps left behind, so only the prepared files
 * are committed. `writeAtomically` is both steps with nothing in between.
 *
 * An output path that already holds anything this build would not write, a `.git` entry above
 * all, is refused before anything is written and again just before the swap, because the swap
 * replaces the whole directory (ruling G41). An unchanged rebuild into a directory a build wrote
 * holds only files the build writes again, so it goes ahead.
 *
 * This is the only place a POSIX output path becomes an operating-system path, and the only place
 * line endings are enforced: every `\r\n` or lone `\r` becomes `\n` and a non-empty file ends in a
 * newline, so output bytes do not depend on the machine (P3). Files are written sequentially in code-unit path order, so even a failure part-way
 * through is reproducible.
 */
export class OutputFileWriterService {
  /**
   * @param fileSystem - the file system to write through.
   * @param random - names the temporary directory. It never influences output bytes.
   */
  constructor(
    private readonly fileSystem: IFileSystem,
    private readonly random: IRandom,
  ) {}

  /**
   * Writes the files to the output path, replacing whatever it held.
   *
   * @param outputPath - the directory to write the SDK into. Created, with its parents, when absent.
   * @param files - the SDK's files, with POSIX paths relative to `outputPath`, in any order.
   * @throws {OutputWriteFailedException} when a path is absolute, escapes the output root or repeats,
   *   or when the file system refuses a step. The output path is then unchanged.
   * @throws {OutputPathNotOwnedException} when the output path holds anything this build would not
   *   write. The output path is then unchanged.
   */
  async writeAtomically(outputPath: string, files: readonly IOutputFile[]): Promise<void> {
    await this.commit(await this.prepare(outputPath, files));
  }

  /**
   * Writes the files into a new temporary sibling of the output path, leaving the output path as
   * it is.
   *
   * @param outputPath - the directory the files will be committed to.
   * @param files - the SDK's files, with POSIX paths relative to `outputPath`, in any order.
   * @returns the prepared output, whose `temporaryPath` holds the files.
   * @throws {OutputWriteFailedException} when a path is absolute, escapes the output root or repeats,
   *   or when the file system refuses a step. No temporary directory is left behind.
   * @throws {OutputPathNotOwnedException} when the output path holds anything these files do not
   *   include. Nothing is written.
   */
  async prepare(outputPath: string, files: readonly IOutputFile[]): Promise<IPreparedOutput> {
    const sortedFiles = this.requireSafeSortedFiles(outputPath, files);
    const rootPath = resolve(outputPath);
    await this.assertOutputPathOwned(outputPath, rootPath, sortedFiles);
    const suffix = this.nextSuffix();
    const prepared: IPreparedOutput = {
      outputPath,
      rootPath,
      temporaryPath: `${rootPath}.stainlex-tmp-${suffix}`,
      backupPath: `${rootPath}.stainlex-old-${suffix}`,
      files: sortedFiles,
    };
    await this.createTemporaryDirectory(outputPath, prepared.temporaryPath);
    try {
      await this.writeFiles(prepared.temporaryPath, sortedFiles);
    } catch (error) {
      throw await this.abandonTemporaryDirectory(prepared, error);
    }
    return prepared;
  }

  /**
   * Replaces the output path with the prepared files, and only them.
   *
   * @param prepared - what `prepare` returned.
   * @throws {OutputWriteFailedException} when the file system refuses a step. The output path is
   *   then unchanged and the temporary directory is gone.
   * @throws {OutputPathNotOwnedException} when something this build would not write appeared in
   *   the output path since `prepare`. The output path is then unchanged and the temporary
   *   directory is gone.
   * @remarks
   * Anything in the temporary directory that `prepare` did not write, such as a build-info file,
   * a cache or a mock server's log left by a check, is deleted before the swap.
   */
  async commit(prepared: IPreparedOutput): Promise<void> {
    try {
      await this.assertOutputPathOwned(prepared.outputPath, prepared.rootPath, prepared.files);
      await this.removeUnpreparedEntries(prepared);
      await this.swapIn(
        prepared.outputPath,
        prepared.rootPath,
        prepared.temporaryPath,
        prepared.backupPath,
      );
    } catch (error) {
      throw await this.abandonTemporaryDirectory(prepared, error);
    }
  }

  /**
   * Deletes the prepared files, leaving the output path as it is.
   *
   * @param prepared - what `prepare` returned.
   * @throws {OutputWriteFailedException} naming the temporary directory when it cannot be deleted,
   *   so a leftover is never silent.
   */
  async discard(prepared: IPreparedOutput): Promise<void> {
    const cleanupFailure = await this.removeBestEffort(prepared.temporaryPath);
    if (cleanupFailure !== null) {
      throw new OutputWriteFailedException(
        prepared.outputPath,
        `the temporary directory '${prepared.temporaryPath}' could not be deleted (${cleanupFailure})`,
        [prepared.temporaryPath],
      );
    }
  }

  /**
   * Refuses an output path that holds anything the given files do not include (ruling G41).
   *
   * @param outputPath - the output path, for the exception message.
   * @param rootPath - the absolute output path.
   * @param files - the files the build writes.
   * @throws {OutputPathNotOwnedException} naming a `.git` entry first, then the first other entry
   *   in path order that is neither one of the files nor a directory holding one. An output path
   *   that exists but cannot be listed as a directory is refused too.
   * @remarks
   * There is no ownership marker file: the build's own file set is the test, so an output path
   * written by an earlier build of the same inputs passes, and a hand-written file, a Git
   * repository or any other content stops the build before it is deleted (P5).
   */
  private async assertOutputPathOwned(
    outputPath: string,
    rootPath: string,
    files: readonly IOutputFile[],
  ): Promise<void> {
    if (!(await this.fileSystem.exists(rootPath))) {
      return;
    }
    const entries = await this.fileSystem.listEntries(rootPath).catch((error: unknown) => {
      throw new OutputPathNotOwnedException(
        outputPath,
        `something that is not a directory stainlex can list (${this.describeError(error)})`,
      );
    });
    if (entries.some((entry) => entry.path === gitEntryName)) {
      throw new OutputPathNotOwnedException(outputPath, `'${gitEntryName}', a Git repository`);
    }
    const preparedEntryKeys = this.listPreparedEntryKeys(files);
    const foreignEntry = entries.find((entry) => !preparedEntryKeys.has(this.toEntryKey(entry)));
    if (foreignEntry !== undefined) {
      throw new OutputPathNotOwnedException(
        outputPath,
        `'${foreignEntry.path}', which this build does not write`,
      );
    }
  }

  /**
   * Deletes every file and directory in the temporary directory that `prepare` did not write.
   *
   * @param prepared - the prepared output.
   */
  private async removeUnpreparedEntries(prepared: IPreparedOutput): Promise<void> {
    const preparedEntryKeys = this.listPreparedEntryKeys(prepared.files);
    const removedDirectories: string[] = [];
    for (const entry of await this.fileSystem.listEntries(prepared.temporaryPath)) {
      const isPrepared = preparedEntryKeys.has(this.toEntryKey(entry));
      const isInsideRemoved = removedDirectories.some((directory) =>
        entry.path.startsWith(`${directory}/`),
      );
      if (!isPrepared && !isInsideRemoved) {
        await this.fileSystem.remove(join(prepared.temporaryPath, ...entry.path.split('/')));
        removedDirectories.push(entry.path);
      }
    }
  }

  /**
   * Lists what writing the files creates: each file, and each directory that holds one.
   *
   * @param files - the files a build writes.
   * @returns the entry key of every file and directory, as {@link toEntryKey} spells it.
   */
  private listPreparedEntryKeys(files: readonly IOutputFile[]): ReadonlySet<string> {
    const directoryKeys = files.flatMap((file) =>
      this.listAncestorDirectories(file.path).map((directory) => `${directory}/`),
    );
    return new Set([...files.map((file) => file.path), ...directoryKeys]);
  }

  /**
   * @param entry - a listed file or directory.
   * @returns its path, with a trailing `/` for a directory, so a file and a directory of the same
   *   name are told apart.
   */
  private toEntryKey(entry: IFileSystemEntry): string {
    return entry.isDirectory ? `${entry.path}/` : entry.path;
  }

  /**
   * @param path - a relative POSIX file path, such as `src/core/error.ts`.
   * @returns the directories it sits in, outermost first: `src`, `src/core`.
   */
  private listAncestorDirectories(path: string): readonly string[] {
    const segments = path.split('/').slice(0, -1);
    return segments.map((_, index) => segments.slice(0, index + 1).join('/'));
  }

  /**
   * Validates every path, normalises every file and sorts them, before anything touches the disk.
   *
   * @param outputPath - the output path, for the exception message.
   * @param files - the files as the writer produced them.
   * @returns new files with normalised paths and content, sorted by path in code-unit order.
   */
  private requireSafeSortedFiles(
    outputPath: string,
    files: readonly IOutputFile[],
  ): readonly IOutputFile[] {
    const seenPaths = new Set<string>();
    const safeFiles = files.map((file) => {
      const path = this.requireRelativePosixPath(outputPath, file.path);
      if (seenPaths.has(path)) {
        throw new OutputWriteFailedException(outputPath, `'${path}' is produced more than once`);
      }
      seenPaths.add(path);
      const safeFile: IOutputFile = { path, content: this.normaliseContent(file.content) };
      return file.isExecutable === true ? { ...safeFile, isExecutable: true } : safeFile;
    });
    // Code-unit order, not `localeCompare`: the order must not depend on the machine's locale.
    return safeFiles.sort((left, right) => {
      if (left.path === right.path) {
        return 0;
      }
      return left.path < right.path ? -1 : 1;
    });
  }

  /**
   * Rejects a path that is not a plain relative POSIX path inside the output root.
   *
   * @param outputPath - the output path, for the exception message.
   * @param path - the path a writer gave a file.
   * @returns the path normalised, so `a/./b.ts` and `a/b.ts` are recognised as one file.
   */
  private requireRelativePosixPath(outputPath: string, path: string): string {
    const normalised = posix.normalize(path);
    const escapesRoot = normalised === '.' || normalised === '..' || normalised.startsWith('../');
    if (this.isMalformedPath(path) || escapesRoot) {
      throw new OutputWriteFailedException(
        outputPath,
        `'${path}' is not a relative POSIX file path inside the output root`,
      );
    }
    return normalised;
  }

  /**
   * Says whether a path is empty, names a directory, or is not POSIX-relative in form.
   *
   * @param path - the path a writer gave a file.
   * @returns `true` for an empty path, a trailing slash, a backslash, or an absolute path (POSIX or
   *   Windows drive).
   */
  private isMalformedPath(path: string): boolean {
    return (
      path === '' ||
      path.includes('\\') ||
      path.endsWith('/') ||
      posix.isAbsolute(path) ||
      windowsDrivePattern.test(path)
    );
  }

  /**
   * Enforces LF line endings and a final newline, and changes nothing else.
   *
   * @param content - the file text as produced.
   * @returns the text with `\r\n` and lone `\r` as `\n`. A non-empty file gains one `\n` only when it
   *   does not already end in one, and an empty file stays empty.
   * @remarks
   * Trailing blank lines are kept: they are content the target writer chose, and dropping them would
   * change bytes the writer did not ask to change.
   */
  private normaliseContent(content: string): string {
    const lfContent = content.replace(/\r\n?/g, '\n');
    if (lfContent === '' || lfContent.endsWith('\n')) {
      return lfContent;
    }
    return `${lfContent}\n`;
  }

  /**
   * Derives the temporary-directory suffix from the random port.
   *
   * @returns a fixed-width base-36 string.
   */
  private nextSuffix(): string {
    const value = Math.floor(this.random.nextFloat() * suffixRadix ** suffixLength);
    return value.toString(suffixRadix).padStart(suffixLength, '0');
  }

  /**
   * Writes every file into the temporary directory, in order.
   *
   * @param temporaryPath - the directory to fill, which already exists.
   * @param sortedFiles - the validated, normalised files.
   */
  private async writeFiles(
    temporaryPath: string,
    sortedFiles: readonly IOutputFile[],
  ): Promise<void> {
    const createdDirectories = new Set<string>([temporaryPath]);
    for (const file of sortedFiles) {
      const filePath = join(temporaryPath, ...file.path.split('/'));
      const directory = dirname(filePath);
      if (!createdDirectories.has(directory)) {
        await this.fileSystem.makeDirectory(directory);
        createdDirectories.add(directory);
      }
      await this.fileSystem.writeFile(filePath, file.content);
      if (file.isExecutable === true) {
        await this.fileSystem.makeExecutable(filePath);
      }
    }
  }

  /**
   * Creates the temporary directory, which must be new.
   *
   * @param outputPath - the output path, for the exception message.
   * @param temporaryPath - the directory to create beside the output path.
   * @throws {OutputWriteFailedException} when the directory already exists, or cannot be created.
   * @remarks
   * Exclusive, because with a deterministic `IRandom` a leftover directory from a crashed run has
   * the same name, and merging into it would put that run's stale files in the new SDK. A directory
   * this run did not create is never deleted, so nothing is cleaned up on this failure.
   */
  private async createTemporaryDirectory(outputPath: string, temporaryPath: string): Promise<void> {
    try {
      await this.fileSystem.makeDirectory(dirname(temporaryPath));
      await this.fileSystem.createExclusiveDirectory(temporaryPath);
    } catch (error) {
      throw new OutputWriteFailedException(
        outputPath,
        `cannot create the temporary directory '${temporaryPath}' (it must not already exist; delete a leftover from an earlier run by hand): ${this.describeError(error)}`,
        [temporaryPath, dirname(temporaryPath)],
      );
    }
  }

  /**
   * Renames the finished directory over the output path.
   *
   * @param outputPath - the output path, for the exception message.
   * @param rootPath - the absolute output path.
   * @param temporaryPath - the finished directory.
   * @param backupPath - where the previous output waits during the swap.
   * @throws {OutputWriteFailedException} naming `backupPath` when the previous output could not be
   *   put back, and any file-system error otherwise.
   * @remarks
   * A non-empty directory cannot be renamed over, so the previous output is moved aside first. If
   * the second rename fails, the previous output is moved back. Once the new output is in place the
   * write has committed, so deleting the backup is best effort: a committed write never surfaces
   * as a failure, and a leftover backup is only clutter.
   */
  private async swapIn(
    outputPath: string,
    rootPath: string,
    temporaryPath: string,
    backupPath: string,
  ): Promise<void> {
    if (!(await this.fileSystem.exists(rootPath))) {
      await this.fileSystem.rename(temporaryPath, rootPath);
      return;
    }
    await this.fileSystem.rename(rootPath, backupPath);
    try {
      await this.fileSystem.rename(temporaryPath, rootPath);
    } catch (error) {
      await this.restorePreviousOutput(outputPath, rootPath, backupPath, error);
      throw error;
    }
    await this.removeBestEffort(backupPath);
  }

  /**
   * Moves the previous output back after a failed swap.
   *
   * @param outputPath - the output path, for the exception message.
   * @param rootPath - the absolute output path.
   * @param backupPath - where the previous output is waiting.
   * @param swapError - why the swap failed.
   * @throws {OutputWriteFailedException} when the restore itself fails, telling the user where the
   *   previous output is. When the restore works, nothing is thrown and the caller rethrows the swap
   *   error.
   */
  private async restorePreviousOutput(
    outputPath: string,
    rootPath: string,
    backupPath: string,
    swapError: unknown,
  ): Promise<void> {
    try {
      await this.fileSystem.rename(backupPath, rootPath);
    } catch (restoreError) {
      throw new OutputWriteFailedException(
        outputPath,
        `${this.describeError(swapError)}; the previous output could not be put back (${this.describeError(restoreError)}) and is still at '${backupPath}'`,
        [backupPath, rootPath],
      );
    }
  }

  /**
   * Deletes the temporary directory this run created, and builds the exception to throw.
   *
   * @param prepared - the output being written: its output path for the message, the temporary
   *   directory this run created, and the backup path a failed swap may name.
   * @param error - whatever made the write fail.
   * @returns the exception to throw. A deliberate failure (a `DomainException`) is returned as it
   *   is; anything else becomes an `OutputWriteFailedException` that keeps the original failure in
   *   its message, with a failed cleanup added to it rather than replacing it. It reports the
   *   temporary and backup paths, which a wrapped file-system error may name.
   */
  private async abandonTemporaryDirectory(
    prepared: IPreparedOutput,
    error: unknown,
  ): Promise<DomainException> {
    const { outputPath, temporaryPath, backupPath } = prepared;
    const cleanupFailure = await this.removeBestEffort(temporaryPath);
    if (error instanceof DomainException) {
      return error;
    }
    const cleanupNote =
      cleanupFailure === null
        ? ''
        : `; the temporary directory '${temporaryPath}' could not be deleted (${cleanupFailure})`;
    return new OutputWriteFailedException(
      outputPath,
      `${this.describeError(error)}${cleanupNote}`,
      [temporaryPath, backupPath],
    );
  }

  /**
   * Deletes a path and never throws.
   *
   * @param path - what to delete.
   * @returns `null` when it was deleted, otherwise the reason it was not.
   */
  private async removeBestEffort(path: string): Promise<string | null> {
    try {
      await this.fileSystem.remove(path);
      return null;
    } catch (error) {
      return this.describeError(error);
    }
  }

  /**
   * @param error - whatever was thrown.
   * @returns its message when it is an `Error`, otherwise its string form.
   */
  private describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
