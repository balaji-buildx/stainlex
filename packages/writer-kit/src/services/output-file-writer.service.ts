import { dirname, join, posix, resolve } from 'node:path';

import { OutputWriteFailedException } from '../exceptions/output-write-failed.exception.js';
import type { IOutputFile } from '../interfaces/i-output-file.js';
import type { IFileSystem } from '../ports/file-system.port.js';
import type { IRandom } from '../ports/random.port.js';

/** Radix and width of the random suffix that names the temporary and backup directories. */
const suffixRadix = 36;
const suffixLength = 8;

/** A Windows drive prefix such as `C:`, which `posix.isAbsolute` does not recognise. */
const windowsDrivePattern = /^[A-Za-z]:/;

/**
 * Commits a target's files to its `output_path` all at once, or not at all.
 *
 * @remarks
 * The files are written into a sibling `<output_path>.stainlex-tmp-<random>` directory and then
 * renamed over the output path, so a failure at any point leaves the previous output exactly as it
 * was and no partial directory behind ("a partial write when a target fails", architecture-v2).
 * The directory is a sibling so the rename stays on one volume, where it is atomic.
 *
 * This is the only place a POSIX output path becomes an operating-system path, and the only place
 * line endings are enforced: LF only, one trailing newline, so output bytes do not depend on the
 * machine (P3). Files are written sequentially in code-unit path order, so even a failure part-way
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
   */
  async writeAtomically(outputPath: string, files: readonly IOutputFile[]): Promise<void> {
    const sortedFiles = this.requireSafeSortedFiles(outputPath, files);
    const rootPath = resolve(outputPath);
    const suffix = this.nextSuffix();
    const temporaryPath = `${rootPath}.stainlex-tmp-${suffix}`;
    const backupPath = `${rootPath}.stainlex-old-${suffix}`;
    try {
      await this.writeFiles(temporaryPath, sortedFiles);
      await this.swapIn(rootPath, temporaryPath, backupPath);
    } catch (error) {
      await this.fileSystem.remove(temporaryPath);
      throw this.toWriteFailure(outputPath, error);
    }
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
      return { path, content: this.normaliseContent(file.content) };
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
   * Enforces LF line endings and exactly one trailing newline.
   *
   * @param content - the file text as produced.
   * @returns the normalised text.
   */
  private normaliseContent(content: string): string {
    return `${content.replace(/\r\n/g, '\n').replace(/\n*$/, '')}\n`;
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
   * Creates the temporary directory and writes every file into it, in order.
   *
   * @param temporaryPath - the directory to fill.
   * @param sortedFiles - the validated, normalised files.
   */
  private async writeFiles(
    temporaryPath: string,
    sortedFiles: readonly IOutputFile[],
  ): Promise<void> {
    await this.fileSystem.makeDirectory(temporaryPath);
    const createdDirectories = new Set<string>([temporaryPath]);
    for (const file of sortedFiles) {
      const filePath = join(temporaryPath, ...file.path.split('/'));
      const directory = dirname(filePath);
      if (!createdDirectories.has(directory)) {
        await this.fileSystem.makeDirectory(directory);
        createdDirectories.add(directory);
      }
      await this.fileSystem.writeFile(filePath, file.content);
    }
  }

  /**
   * Renames the finished directory over the output path.
   *
   * @param rootPath - the absolute output path.
   * @param temporaryPath - the finished directory.
   * @param backupPath - where the previous output waits during the swap.
   * @remarks
   * A non-empty directory cannot be renamed over, so the previous output is moved aside first and
   * deleted only once the new one is in place. If the second rename fails, the previous output is
   * moved back.
   */
  private async swapIn(rootPath: string, temporaryPath: string, backupPath: string): Promise<void> {
    if (!(await this.fileSystem.exists(rootPath))) {
      await this.fileSystem.rename(temporaryPath, rootPath);
      return;
    }
    await this.fileSystem.rename(rootPath, backupPath);
    try {
      await this.fileSystem.rename(temporaryPath, rootPath);
    } catch (error) {
      await this.fileSystem.rename(backupPath, rootPath);
      throw error;
    }
    await this.fileSystem.remove(backupPath);
  }

  /**
   * Wraps a file-system failure as a domain exception, and leaves one that already is one alone.
   *
   * @param outputPath - the output path, for the exception message.
   * @param error - whatever was thrown.
   * @returns the exception to throw.
   */
  private toWriteFailure(outputPath: string, error: unknown): OutputWriteFailedException {
    if (error instanceof OutputWriteFailedException) {
      return error;
    }
    return new OutputWriteFailedException(
      outputPath,
      error instanceof Error ? error.message : String(error),
    );
  }
}
