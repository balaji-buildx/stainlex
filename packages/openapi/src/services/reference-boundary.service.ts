import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import type { IReferenceBoundary } from '../interfaces/i-reference-boundary.js';

/**
 * Names local files by identity and keeps a spec's local `$ref`s inside the directory it may read
 * (D51).
 *
 * @remarks
 * A spec arrives in untrusted pull requests, so a local `$ref` must not reach a file such as a CI
 * runner's credentials and inline it into the SDK. A local `$ref` is followed only inside the
 * repository that holds the root spec (its nearest ancestor with a `.git`, a directory or, in a
 * worktree or submodule, a file), or inside the root spec's own directory when no repository holds
 * it. Containment is judged on real paths, so neither `..`, an absolute path nor a symbolic link
 * leads out, and a target that does not exist is judged by its nearest existing ancestor, so the
 * finding never says whether a file outside exists.
 */
export class ReferenceBoundaryService {
  /**
   * Finds the directory a root spec's local `$ref`s are confined to.
   *
   * @param rootPath - the root spec file, which exists.
   * @returns the repository that holds it, else its own directory.
   */
  findBoundary(rootPath: string): IReferenceBoundary {
    const specDirectory = realpathSync.native(dirname(resolve(rootPath)));
    let directory = specDirectory;
    while (!existsSync(join(directory, '.git'))) {
      const parent = dirname(directory);
      if (parent === directory) {
        return { directory: this.toComparablePath(specDirectory), isRepository: false };
      }
      directory = parent;
    }
    return { directory: this.toComparablePath(directory), isRepository: true };
  }

  /**
   * Whether a local file lies inside a boundary, judged on its real path.
   *
   * @param boundary - the root spec's boundary.
   * @param path - the file, which need not exist.
   * @returns `true` for the boundary itself or anything below it.
   */
  contains(boundary: IReferenceBoundary, path: string): boolean {
    const fromBoundary = relative(
      boundary.directory,
      this.toComparablePath(this.resolveRealPath(resolve(path))),
    );
    const isAbove = fromBoundary === '..' || fromBoundary.startsWith(`..${sep}`);
    // `relative` gives an absolute path for another drive on Windows.
    return !isAbove && !isAbsolute(fromBoundary);
  }

  /**
   * Names a local file by identity, so two spellings of one path are one file.
   *
   * @param path - a file that exists.
   * @returns its real path, lower-cased on Windows.
   */
  toLocalFileKey(path: string): string {
    return this.toComparablePath(realpathSync.native(path));
  }

  /**
   * Resolves symbolic links in a path whose tail may not exist: the real path of its nearest
   * existing ancestor, with the rest of the path appended.
   */
  private resolveRealPath(path: string): string {
    if (existsSync(path)) {
      return realpathSync.native(path);
    }
    const parent = dirname(path);
    return parent === path ? path : join(this.resolveRealPath(parent), basename(path));
  }

  /** Lower-cases a path on Windows, whose file system ignores case. */
  private toComparablePath(path: string): string {
    return process.platform === 'win32' ? path.toLowerCase() : path;
  }
}
