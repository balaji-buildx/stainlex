import { isAbsolute, relative, resolve } from 'node:path';

import { type IWorkspace, toPosixPath } from '@stainlex/config';
import type { DomainException, IDiagnostic } from '@stainlex/diagnostics';

import type { IRelativePathScope } from '../interfaces/i-relative-path-scope.js';
import type { IRelativeWorkspace } from '../interfaces/i-relative-workspace.js';
import type { IWrittenTarget } from '../interfaces/i-written-target.js';

/**
 * Before a path in text: not inside a word, a path, a URL or a JSON pointer.
 */
const pathStartBoundary = String.raw`(?<![\w./\\:#~-])`;

/**
 * After a path in text: nothing that would continue it. A sentence's final `.` or `,` may follow.
 */
const pathEndBoundary = String.raw`(?![\w/\\~-]|\.[\w/\\~-])`;

/** The rest of a path below a known one: up to whitespace, a quote, a bracket, `,` or `;`. */
const pathRest = String.raw`(?:[/\\][^\s'"\x60()[\],;]*)?`;

/** A Windows drive-letter path, which also appears in text in its native, backslashed spelling. */
const driveLetterPath = /^[A-Za-z]:\//;

/** A filesystem root (`/` or a drive's `C:/`), which as text is too short to rewrite safely. */
const filesystemRoot = /^(?:[A-Za-z]:)?\/$/;

/**
 * Makes every path a run reports relative to the workspace root, POSIX-separated (ruling T2a), so
 * the same project gives the same report wherever it sits on disk (P3).
 *
 * @remarks
 * - Stages and producers work with absolute paths, because they read and write files by them. This
 *   service is the one owner of the rewrite, run once over a run's final diagnostics, written
 *   targets and deliberate failure, so no producer has to know the root.
 * - A location's `file` and a written target's `outputPath` are made relative when they are
 *   absolute file paths. A remote document's URL is left as it is.
 * - Text (a diagnostic's `message` and `fix`, an exception's message) is rewritten narrowly, so an
 *   endpoint, a JSON pointer or a URL that happens to contain the root is never touched:
 *   - only paths the run knows are rewritten: the diagnostic's own location files or the paths an
 *     exception reports, and the workspace's own files and output paths, each with whatever path
 *     lies below it. Both the POSIX and the native Windows spelling are matched, and the result is
 *     POSIX;
 *   - the root itself, standing alone, is written `./`, unless it is a filesystem root (`/`,
 *     `C:/`), which would match every bare `/`;
 *   - a match must start where no word, path, URL or pointer continues before it, and end where
 *     nothing continues the path after it (a sentence's final `.` may follow).
 * - Any other absolute path stays as it is: an unknown file below the root, or a directory outside
 *   it that no exception reports.
 */
export class WorkspaceRelativePathService {
  /**
   * The scope a run starts with, before discovery has found the workspace.
   *
   * @param startDirectory - where stainlex was run, absolute or relative to the process.
   * @returns the start directory, absolute and POSIX, as the root, with no known paths.
   */
  createStartScope(startDirectory: string): IRelativePathScope {
    return { rootDirectory: toPosixPath(resolve(startDirectory)), knownPaths: [] };
  }

  /**
   * The scope of a run once discovery has found the workspace.
   *
   * @param workspace - the discovered workspace.
   * @returns its root, and its workspace file, config, specs and output paths as known paths.
   */
  createWorkspaceScope(workspace: IWorkspace): IRelativePathScope {
    return {
      rootDirectory: workspace.rootDirectory,
      knownPaths: [
        ...(workspace.workspaceFilePath === null ? [] : [workspace.workspaceFilePath]),
        workspace.configPath,
        ...workspace.specPaths,
        ...workspace.targetOutputPaths.map((targetOutputPath) => targetOutputPath.outputPath),
      ],
    };
  }

  /**
   * Copies diagnostics with their paths relative to the root.
   *
   * @param diagnostics - the run's final diagnostics, in output order.
   * @param scope - the root and the paths the run knows.
   * @returns new diagnostics in the same order, with every other field unchanged.
   */
  toRelativeDiagnostics(
    diagnostics: readonly IDiagnostic[],
    scope: IRelativePathScope,
  ): IDiagnostic[] {
    return diagnostics.map((diagnostic) => this.toRelativeDiagnostic(diagnostic, scope));
  }

  /**
   * Copies written targets with their output paths relative to the root.
   *
   * @param writtenTargets - the targets the build wrote, in registry order.
   * @param scope - the root.
   * @returns new written targets in the same order.
   */
  toRelativeWrittenTargets(
    writtenTargets: readonly IWrittenTarget[],
    scope: IRelativePathScope,
  ): IWrittenTarget[] {
    return writtenTargets.map((writtenTarget) => ({
      ...writtenTarget,
      outputPath: this.toRelativePath(writtenTarget.outputPath, scope.rootDirectory),
    }));
  }

  /**
   * The relative form of a workspace, for `workspace init` and `status`.
   *
   * @param workspace - a discovered or written workspace, its paths absolute.
   * @returns its workspace file, config, specs and output paths relative to its root,
   *   POSIX-separated, and its pinned version.
   */
  toRelativeWorkspace(workspace: IWorkspace): IRelativeWorkspace {
    const root = workspace.rootDirectory;
    const { workspaceFilePath } = workspace;
    return {
      workspaceFilePath:
        workspaceFilePath === null ? null : this.toRelativePath(workspaceFilePath, root),
      configPath: this.toRelativePath(workspace.configPath, root),
      specPaths: workspace.specPaths.map((specPath) => this.toRelativePath(specPath, root)),
      targetOutputPaths: workspace.targetOutputPaths.map((targetOutputPath) => ({
        target: targetOutputPath.target,
        outputPath: this.toRelativePath(targetOutputPath.outputPath, root),
      })),
      generatorVersion: workspace.generatorVersion,
    };
  }

  /**
   * Rewrites a deliberate failure's message so the paths it reports are relative to the root.
   *
   * @param exception - the failure that ended the run. Its `message` is replaced in place.
   * @param scope - the root and the paths the run knows.
   */
  applyRelativePaths(exception: DomainException, scope: IRelativePathScope): void {
    exception.message = this.toRelativeText(exception.message, exception.reportedPaths, scope);
  }

  /**
   * One diagnostic, with its location files and the paths in its text made relative.
   */
  private toRelativeDiagnostic(diagnostic: IDiagnostic, scope: IRelativePathScope): IDiagnostic {
    const { spec, config, surface } = diagnostic.location;
    const locationFiles = [spec?.file, config?.file].filter((file) => file !== undefined);
    const root = scope.rootDirectory;
    return {
      ...diagnostic,
      message: this.toRelativeText(diagnostic.message, locationFiles, scope),
      location: {
        spec: spec && { ...spec, file: this.toRelativePath(spec.file, root) },
        config: config && { ...config, file: this.toRelativePath(config.file, root) },
        surface,
      },
      fix:
        diagnostic.fix === null ? null : this.toRelativeText(diagnostic.fix, locationFiles, scope),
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
    const relativePath = toPosixPath(relative(rootDirectory, path));
    return relativePath === '' ? '.' : relativePath;
  }

  /**
   * Text with every known path, and the root standing alone, made relative. Longer paths go first,
   * so the most specific spelling of a path is the one matched.
   *
   * @param ownPaths - the paths this diagnostic or exception names besides the workspace's own.
   */
  private toRelativeText(
    text: string,
    ownPaths: readonly string[],
    scope: IRelativePathScope,
  ): string {
    const paths = [...new Set([...ownPaths, ...scope.knownPaths])]
      .map((path) => path.replaceAll('\\', '/'))
      .filter((path) => isAbsolute(path))
      .sort((left, right) => right.length - left.length);
    const withKnownPaths = paths.reduce(
      (current, path) => this.replacePath(current, path, scope.rootDirectory),
      text,
    );
    if (filesystemRoot.test(scope.rootDirectory)) {
      return withKnownPaths;
    }
    return this.spellingsOf(scope.rootDirectory).reduce(
      (current, spelling) =>
        current.replace(
          new RegExp(`${pathStartBoundary}${this.escape(spelling)}[/\\\\]?${pathEndBoundary}`, 'g'),
          './',
        ),
      withKnownPaths,
    );
  }

  /**
   * Replaces one known path, with whatever path lies below it, in both its spellings.
   */
  private replacePath(text: string, path: string, rootDirectory: string): string {
    const relativeBase = this.toRelativePath(path, rootDirectory);
    return this.spellingsOf(path).reduce(
      (current, spelling) =>
        current.replace(
          new RegExp(
            `${pathStartBoundary}${this.escape(spelling)}(${pathRest})${pathEndBoundary}`,
            'g',
          ),
          (_match, rest: string) => this.joinRelative(relativeBase, rest),
        ),
      text,
    );
  }

  /**
   * A relative base and the rest of a path below it, joined with `/`, or `./` for the root.
   */
  private joinRelative(relativeBase: string, rest: string): string {
    const parts = [relativeBase, rest.replaceAll('\\', '/').replace(/^\//, '')].filter(
      (part) => part !== '' && part !== '.',
    );
    return parts.length === 0 ? './' : parts.join('/');
  }

  /**
   * A POSIX path as text may spell it: as it is, and with backslashes for a drive-letter path.
   */
  private spellingsOf(path: string): readonly string[] {
    return driveLetterPath.test(path) ? [path, path.replaceAll('/', '\\')] : [path];
  }

  /**
   * A literal string as a regular expression source.
   */
  private escape(literal: string): string {
    return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
