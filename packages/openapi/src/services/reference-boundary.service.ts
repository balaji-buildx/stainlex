import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';

import { referenceLinkLimits } from '../constants/reference-link-limits.constant.js';
import { ReferenceEntryKind } from '../enums/reference-entry-kind.enum.js';
import type { IReferenceBoundary } from '../interfaces/i-reference-boundary.js';
import type { IReferenceLinkRedirect } from '../interfaces/i-reference-link-redirect.js';
import type { IReferenceWalk } from '../interfaces/i-reference-walk.js';
import type { IReferenceFileSystem } from '../ports/reference-file-system.port.js';
import { NodeReferenceFileSystem } from './node.reference-file-system.js';

/** Splits a path into components on either separator on Windows, on `/` elsewhere. */
const componentSeparator = sep === '\\' ? /[\\/]+/ : /\/+/;

/** Splits a path into its non-empty components. */
function splitComponents(path: string): string[] {
  return path.split(componentSeparator).filter((component) => component !== '');
}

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
 * connection to a host the spec chose. Only a target that is lexically inside is then walked from
 * the boundary down, one component at a time, and each link met on the way (a symbolic link or a
 * Windows junction, even one committed to the repository) is read one hop only and judged
 * lexically before it is followed: a link to a UNC share, another drive or anywhere outside the
 * boundary is refused without a `realpath` ever touching it. A target that does not exist is
 * judged by the part that does, so the finding never says whether a file outside exists.
 */
export class ReferenceBoundaryService {
  constructor(private readonly fileSystem: IReferenceFileSystem = new NodeReferenceFileSystem()) {}

  /**
   * Finds the directory a root spec's local `$ref`s are confined to.
   *
   * @param rootPath - the root spec file, which exists.
   * @returns the repository that holds it, else its own directory.
   */
  findBoundary(rootPath: string): IReferenceBoundary {
    const lexicalSpecDirectory = dirname(resolve(rootPath));
    const specDirectory = this.fileSystem.realPath(lexicalSpecDirectory);
    let directory = specDirectory;
    let lexicalDirectory = lexicalSpecDirectory;
    while (!this.fileSystem.exists(join(directory, '.git'))) {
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
   * only for a target lexically inside, link by link from the boundary down.
   *
   * @param boundary - the root spec's boundary.
   * @param path - the file, which need not exist.
   * @returns `true` for the boundary itself or anything below it.
   */
  contains(boundary: IReferenceBoundary, path: string): boolean {
    const target = this.toComparablePath(resolve(path));
    const start = [boundary.lexicalDirectory, boundary.directory].find((directory) =>
      this.isWithin(directory, target),
    );
    return (
      start !== undefined &&
      this.walkWithinBoundary(boundary, splitComponents(relative(start, target)))
    );
  }

  /**
   * Names a local file by identity, so two spellings of one path are one file.
   *
   * @param path - a file that exists.
   * @returns its real path, lower-cased on Windows.
   */
  toLocalFileKey(path: string): string {
    return this.toComparablePath(this.fileSystem.realPath(path));
  }

  /**
   * Follows path components from the boundary's real directory, reading each link one hop only
   * and refusing the first step that leaves the boundary.
   *
   * @param boundary - the root spec's boundary.
   * @param components - the target's components below a directory that is the boundary.
   * @returns `false` when a step, a link target or a loop of links leaves the boundary.
   */
  private walkWithinBoundary(boundary: IReferenceBoundary, components: readonly string[]): boolean {
    const walk: IReferenceWalk = {
      directory: boundary.directory,
      pending: [...components],
      hops: 0,
      isInside: true,
    };
    while (walk.pending.length > 0) {
      this.advanceWalk(boundary, walk);
    }
    return walk.isInside;
  }

  /**
   * Takes one step of a walk: into a directory, across a link, or to a verdict. A step outside the
   * boundary, a link that leaves it, too many links, or a missing entry (judged by the tail that
   * would follow it) ends the walk.
   */
  private advanceWalk(boundary: IReferenceBoundary, walk: IReferenceWalk): void {
    const next = this.stepInto(walk.directory, walk.pending.shift() ?? '');
    walk.isInside = this.isInside(boundary, next);
    const kind = walk.isInside ? this.fileSystem.classify(next) : null;
    if (kind === ReferenceEntryKind.link) {
      this.followLink(boundary, walk, next);
    } else if (kind === ReferenceEntryKind.other) {
      walk.directory = next;
    } else if (kind === ReferenceEntryKind.missing) {
      walk.isInside = this.isInside(boundary, resolve(next, ...walk.pending));
      walk.pending.length = 0;
    }
    if (!walk.isInside) {
      walk.pending.length = 0;
    }
  }

  /** Crosses one link: the walk continues from where the link points, or is refused. */
  private followLink(boundary: IReferenceBoundary, walk: IReferenceWalk, linkPath: string): void {
    walk.hops += 1;
    const redirect =
      walk.hops > referenceLinkLimits.maxHops ? null : this.redirectLink(boundary, linkPath);
    if (redirect === null) {
      walk.isInside = false;
      return;
    }
    walk.directory = redirect.directory;
    walk.pending.unshift(...redirect.components);
  }

  /** Whether a path, spelled as given, is the boundary directory or below it. */
  private isInside(boundary: IReferenceBoundary, path: string): boolean {
    return this.isWithin(boundary.directory, this.toComparablePath(path));
  }

  /** Steps from a real directory into one path component; `..` is its real parent. */
  private stepInto(directory: string, component: string): string {
    if (component === '..') {
      return dirname(directory);
    }
    return component === '.' ? directory : join(directory, component);
  }

  /**
   * Reads one link and judges its target lexically before anything follows it.
   *
   * @param boundary - the root spec's boundary.
   * @param linkPath - a link, at a real path inside the boundary.
   * @returns where the walk continues, or `null` for a target that leaves the boundary: a UNC or
   *   `\\?\` path, another drive, a drive-relative path, a path elsewhere, or an absolute path
   *   that climbs with `..` (which a lexical reading cannot place).
   */
  private redirectLink(
    boundary: IReferenceBoundary,
    linkPath: string,
  ): IReferenceLinkRedirect | null {
    const linkTarget = this.fileSystem.readLink(linkPath);
    if (sep === '\\' && /^[a-z]:(?![\\/])/i.test(linkTarget)) {
      // A drive-relative target (`C:foo`) resolves against the process's directory on that drive.
      return null;
    }
    if (parse(linkTarget).root === '') {
      return { directory: dirname(linkPath), components: splitComponents(linkTarget) };
    }
    return this.redirectAbsoluteLink(boundary, linkTarget);
  }

  /**
   * Judges an absolute link target against the boundary as spelled lexically and as resolved, so a
   * link written through an alias of the repository (a symlinked workspace, `/var` for
   * `/private/var`, a Windows short name) is followed, and one that leaves it is not.
   */
  private redirectAbsoluteLink(
    boundary: IReferenceBoundary,
    linkTarget: string,
  ): IReferenceLinkRedirect | null {
    const target = this.toComparablePath(resolve(linkTarget));
    const base = [boundary.lexicalDirectory, boundary.directory].find((directory) =>
      this.isWithin(directory, target),
    );
    if (base === undefined || splitComponents(linkTarget).includes('..')) {
      return null;
    }
    return { directory: boundary.directory, components: splitComponents(relative(base, target)) };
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
