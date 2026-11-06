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
 * it.
 *
 * A target is judged twice. First lexically, with no file system call at all: a path that `..`
 * climbs out of the boundary, an absolute path elsewhere, another drive, and a UNC (`//host/share`)
 * or `\\?\` path are refused before anything touches them, so a refusal never opens an SMB
 * connection to a host the spec chose. Only a target that is lexically inside is then judged on its
 * real path, which catches a symbolic link leading out; a target that does not exist is judged by
 * its nearest existing ancestor, so the finding never says whether a file outside exists.
 */
export class ReferenceBoundaryService {
  /**
   * Finds the directory a root spec's local `$ref`s are confined to.
   *
   * @param rootPath - the root spec file, which exists.
   * @returns the repository that holds it, else its own directory.
   */
  findBoundary(rootPath: string): IReferenceBoundary {
    const lexicalSpecDirectory = dirname(resolve(rootPath));
    const specDirectory = realpathSync.native(lexicalSpecDirectory);
    let directory = specDirectory;
    let lexicalDirectory = lexicalSpecDirectory;
    while (!existsSync(join(directory, '.git'))) {
      const parent = dirname(directory);
      if (parent === directory) {
        return this.toBoundary(specDirectory, lexicalSpecDirectory, false);
      }
      directory = parent;
      lexicalDirectory = dirname(lexicalDirectory);
    }
    return this.toBoundary(directory, lexicalDirectory, true);
  }

  /**
   * Whether a local file lies inside a boundary: lexically first, with no file system call, then,
   * only for a target lexically inside, on its real path.
   *
   * @param boundary - the root spec's boundary.
   * @param path - the file, which need not exist.
   * @returns `true` for the boundary itself or anything below it.
   */
  contains(boundary: IReferenceBoundary, path: string): boolean {
    const target = this.toComparablePath(resolve(path));
    const isLexicallyInside =
      this.isWithin(boundary.lexicalDirectory, target) || this.isWithin(boundary.directory, target);
    return (
      isLexicallyInside &&
      this.isWithin(boundary.directory, this.toComparablePath(this.resolveRealPath(resolve(path))))
    );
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

  /**
   * Whether a path is a directory or below it, by their spelling alone: `relative` climbs with `..`
   * out of the directory, and gives an absolute path for another root (a drive, a UNC share).
   */
  private isWithin(directory: string, path: string): boolean {
    const fromDirectory = relative(directory, path);
    const isAbove = fromDirectory === '..' || fromDirectory.startsWith(`..${sep}`);
    return !isAbove && !isAbsolute(fromDirectory);
  }

  private toBoundary(
    directory: string,
    lexicalDirectory: string,
    isRepository: boolean,
  ): IReferenceBoundary {
    return {
      directory: this.toComparablePath(directory),
      lexicalDirectory: this.toComparablePath(lexicalDirectory),
      isRepository,
    };
  }

  /** Lower-cases a path on Windows, whose file system ignores case. */
  private toComparablePath(path: string): string {
    return process.platform === 'win32' ? path.toLowerCase() : path;
  }
}
