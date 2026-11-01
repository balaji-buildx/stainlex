import { dirname, isAbsolute, relative, sep } from 'node:path';

import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IWrittenTarget } from '../interfaces/i-written-target.js';

/**
 * Makes every path a run reports relative to the workspace root, POSIX-separated (ruling T2a), so
 * the same project gives the same report wherever it sits on disk (P3).
 *
 * @remarks
 * - Stages locate findings with absolute paths, because they read files by them. This service runs
 *   once, over a run's final diagnostics and written targets, so no stage has to know the root.
 * - A location's `file` and a written target's `outputPath` are made relative when they are
 *   absolute file paths. A remote document's URL is left as it is.
 * - In a diagnostic's `message` and `fix`, the diagnostic's own location files are replaced by
 *   their relative forms, then every path below the root loses the root's prefix and the root
 *   itself becomes `.`. A path outside the root that is not one of the diagnostic's location files
 *   stays absolute, and so does every path when the root is a filesystem root.
 */
export class WorkspaceRelativePathService {
  /**
   * Copies diagnostics with their paths relative to the root.
   *
   * @param diagnostics - the run's final diagnostics, in output order.
   * @param rootDirectory - the workspace root, absolute and POSIX.
   * @returns new diagnostics in the same order, with every other field unchanged.
   */
  toRelativeDiagnostics(diagnostics: readonly IDiagnostic[], rootDirectory: string): IDiagnostic[] {
    return diagnostics.map((diagnostic) => this.toRelativeDiagnostic(diagnostic, rootDirectory));
  }

  /**
   * Copies written targets with their output paths relative to the root.
   *
   * @param writtenTargets - the targets the build wrote, in registry order.
   * @param rootDirectory - the workspace root, absolute and POSIX.
   * @returns new written targets in the same order.
   */
  toRelativeWrittenTargets(
    writtenTargets: readonly IWrittenTarget[],
    rootDirectory: string,
  ): IWrittenTarget[] {
    return writtenTargets.map((writtenTarget) => ({
      ...writtenTarget,
      outputPath: this.toRelativePath(writtenTarget.outputPath, rootDirectory),
    }));
  }

  /**
   * One diagnostic, with its location files and the paths in its text made relative.
   */
  private toRelativeDiagnostic(diagnostic: IDiagnostic, rootDirectory: string): IDiagnostic {
    const { spec, config } = diagnostic.location;
    const locationFiles = [spec?.file, config?.file].filter((file) => file !== undefined);
    const toRelativeText = (text: string): string =>
      this.toRelativeText(text, locationFiles, rootDirectory);
    return {
      ...diagnostic,
      message: toRelativeText(diagnostic.message),
      location: {
        spec: spec && { ...spec, file: this.toRelativePath(spec.file, rootDirectory) },
        config: config && { ...config, file: this.toRelativePath(config.file, rootDirectory) },
      },
      fix: diagnostic.fix === null ? null : toRelativeText(diagnostic.fix),
    };
  }

  /**
   * A path relative to the root, POSIX-separated, or `.` for the root itself. A path that is not an
   * absolute file path, such as a URL, is returned unchanged.
   */
  private toRelativePath(path: string, rootDirectory: string): string {
    if (!isAbsolute(path)) {
      return path;
    }
    const relativePath = relative(rootDirectory, path).split(sep).join('/');
    return relativePath === '' ? '.' : relativePath;
  }

  /**
   * The paths in a message or fix made relative: the location files first, then anything below the
   * root, then the root itself where it stands alone.
   */
  private toRelativeText(
    text: string,
    locationFiles: readonly string[],
    rootDirectory: string,
  ): string {
    const withLocationFiles = locationFiles.reduce(
      (current, file) => current.replaceAll(file, this.toRelativePath(file, rootDirectory)),
      text,
    );
    if (dirname(rootDirectory) === rootDirectory) {
      return withLocationFiles;
    }
    const escapedRoot = rootDirectory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const standaloneRoot = new RegExp(`${escapedRoot}(?![\\w./-])`, 'g');
    return withLocationFiles.replaceAll(`${rootDirectory}/`, '').replace(standaloneRoot, '.');
  }
}
