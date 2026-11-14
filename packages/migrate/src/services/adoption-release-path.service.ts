import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';
import {
  ReleaseFileInvalidException,
  releaseConfigFileName,
  releaseManifestFileName,
  rootPackagePath,
  type ReleaseExtraFile,
} from '@stainlex/release';

import {
  changelogPath,
  nodePackageManifest,
  pythonPackageManifestPath,
  pythonProjectTable,
  pythonVersionLinePattern,
} from '../constants/adoption-release-path.constant.js';
import type { IAdoptionReleasePathParts } from '../interfaces/i-adoption-release-path-parts.js';
import type { IReleasePathRequest } from '../interfaces/i-release-path-request.js';

/**
 * Writes the manifest version into T1's release-managed paths (repo adoption §4, M7 design §3.3
 * step 3), so that they do not differ from the integrated branch for a reason that is not drift.
 *
 * @remarks
 * - The version is the root package's (`.`) in `.release-please-manifest.json` at the integrated
 *   tip N0, which is what `next` releases from. Reading it at N0 rather than G0 is stainlex's
 *   reading of "so they do not differ from next", UNCONFIRMED.
 * - The release-managed paths, as repo adoption §4 lists them:
 *   - `.release-please-manifest.json` is N0's file, byte for byte;
 *   - each `extra-files` entry of N0's `release-please-config.json` that T1 holds is rewritten by
 *     F38's `ExtraFilesUpdaterService`, as release-please would; an entry T1 does not hold is left
 *     out, since there is nothing to version;
 *   - the package manifest's version field: `package.json` for `release-type: node`,
 *     `pyproject.toml`'s `[project]` table for `python`, nothing for `go` (UNCONFIRMED, see the
 *     constants);
 *   - `CHANGELOG.md` is never rewritten: T1 keeps G0's copy, when G0 has one.
 * - An `extra-files` entry that resolves outside the clone is refused (P5), by the release
 *   package when the config is read and again here against the clone.
 * - A `release-please-config.json` the release package refuses raises its own
 *   `ReleaseFileInvalidException`; its `Release/UnsupportedOption` findings are step 7's to report.
 * - Every git read is in the scratch clone; files are written only into its working tree.
 */
export class AdoptionReleasePathService {
  /**
   * @param parts - the git service, the release file readers and the version rewriter.
   */
  constructor(private readonly parts: IAdoptionReleasePathParts) {}

  /**
   * Writes the manifest version into T1.
   *
   * @param request - the scratch clone, its layout and the collector.
   * @returns the version written; `null` when N0 has no manifest or no root version, and then only
   *   G0's changelog is carried over.
   * @throws ReleaseFileInvalidException when N0's manifest or config is not one the release package reads.
   * @throws GitCommandFailedException when git cannot read the scratch clone.
   */
  async writeManifestVersion(request: IReleasePathRequest): Promise<string | null> {
    const { history } = this.parts.gitRepositoryService;
    const { repositoryPath, layout } = request;
    const [manifestText, configText, changelog] = await Promise.all([
      history.readFileAt(repositoryPath, layout.integratedRef, releaseManifestFileName),
      history.readFileAt(repositoryPath, layout.integratedRef, releaseConfigFileName),
      history.readFileAt(repositoryPath, layout.generatedRef, changelogPath),
    ]);
    if (changelog !== null) {
      await writeFile(join(repositoryPath, changelogPath), changelog);
    }
    return this.writeVersion(repositoryPath, manifestText, configText, request.collector);
  }

  /**
   * Writes G0's own manifest version into the release-managed paths of each of the drift's two
   * comparison trees (coordinator ruling on task 621), so that release state is never counted as
   * generator drift: a version T1 took from N0 is set back to G0's on the T1 side, and the G0 side
   * is written the same way so the two are rewritten alike.
   *
   * @param request - the scratch clone and its layout; its collector is not used, because these
   *   writes repeat {@link writeManifestVersion}'s and their findings are its to report.
   * @param directories - the comparison trees, each a copy outside the clone's working tree.
   * @returns G0's version; `null` when G0 has no manifest or no root version, and then nothing
   *   is written, so a version difference stays drift.
   * @throws ReleaseFileInvalidException when G0's manifest or N0's config is not one the release
   *   package reads.
   * @throws GitCommandFailedException when git cannot read the scratch clone.
   */
  async writeGeneratedVersion(
    request: IReleasePathRequest,
    directories: readonly string[],
  ): Promise<string | null> {
    const { history } = this.parts.gitRepositoryService;
    const { repositoryPath, layout } = request;
    const [manifestText, configText] = await Promise.all([
      history.readFileAt(repositoryPath, layout.generatedRef, releaseManifestFileName),
      history.readFileAt(repositoryPath, layout.integratedRef, releaseConfigFileName),
    ]);
    let version: string | null = null;
    for (const directory of directories) {
      version = await this.writeVersion(
        directory,
        manifestText,
        configText,
        this.parts.createCollector(),
      );
    }
    return version;
  }

  /**
   * Writes a manifest and its root version into one tree's release-managed paths.
   *
   * @param directory - the tree.
   * @param manifestText - the `.release-please-manifest.json` to write, or `null` when there is none.
   * @param configText - N0's `release-please-config.json`, or `null` when it has none.
   * @param collector - receives the version rewriter's findings.
   * @returns the root version written; `null` when there is no manifest or no root version.
   */
  private async writeVersion(
    directory: string,
    manifestText: string | null,
    configText: string | null,
    collector: DiagnosticCollector,
  ): Promise<string | null> {
    if (manifestText === null) {
      return null;
    }
    const { releaseManifestService } = this.parts;
    const manifest = releaseManifestService.read(manifestText, releaseManifestFileName);
    const version = releaseManifestService.findVersion(manifest, rootPackagePath);
    await writeFile(join(directory, releaseManifestFileName), manifestText);
    if (version !== null && configText !== null) {
      await this.writeVersionedFiles(directory, configText, version, collector);
    }
    return version;
  }

  /**
   * Rewrites the version in each `extra-files` entry a tree holds and in the package manifest.
   *
   * @param directory - the tree.
   * @param configText - N0's `release-please-config.json`.
   * @param version - the version.
   * @param collector - receives the version rewriter's findings.
   * @returns once every file is written.
   */
  private async writeVersionedFiles(
    directory: string,
    configText: string,
    version: string,
    collector: DiagnosticCollector,
  ): Promise<void> {
    const { releaseType, extraFiles } = this.parts.releaseConfigService.read(
      configText,
      releaseConfigFileName,
      this.parts.createCollector(),
    );
    const versioned: readonly ReleaseExtraFile[] =
      releaseType === 'node' ? [...extraFiles, nodePackageManifest] : extraFiles;
    for (const extraFile of versioned) {
      const path = this.resolveInsideClone(
        directory,
        typeof extraFile === 'string' ? extraFile : extraFile.path,
      );
      if (existsSync(path)) {
        const content = await readFile(path, 'utf8');
        await writeFile(
          path,
          this.parts.extraFilesUpdaterService.update(extraFile, content, version, collector),
        );
      }
    }
    if (releaseType === 'python') {
      await this.writePythonVersion(join(directory, pythonPackageManifestPath), version);
    }
  }

  /**
   * Resolves an `extra-files` entry against the scratch clone, refusing one that leaves it (P5): a
   * write there could reach the user's own repository beside the clone.
   *
   * @param clonePath - the scratch clone, whose working tree holds T1.
   * @param entry - the entry's path, relative to the repository.
   * @returns the absolute path inside the clone.
   * @throws ReleaseFileInvalidException naming the entry when it resolves outside the clone, or to
   *   the clone's directory itself.
   */
  private resolveInsideClone(clonePath: string, entry: string): string {
    const path = resolve(clonePath, entry);
    const fromClone = relative(clonePath, path);
    const isOutside =
      fromClone === '..' || fromClone.startsWith(`..${sep}`) || isAbsolute(fromClone);
    if (isOutside || fromClone === '') {
      throw new ReleaseFileInvalidException(
        releaseConfigFileName,
        `the extra-files entry '${entry}' resolves outside the repository`,
      );
    }
    return path;
  }

  /**
   * Sets the first `version = "…"` line of `pyproject.toml`'s `[project]` table.
   *
   * @param path - T1's `pyproject.toml`; nothing is written when it does not exist.
   * @param version - the manifest version.
   * @returns once the file is written.
   */
  private async writePythonVersion(path: string, version: string): Promise<void> {
    if (!existsSync(path)) {
      return;
    }
    const lines = (await readFile(path, 'utf8')).split('\n');
    const tableStart = lines.findIndex((line) => line.trim() === pythonProjectTable);
    const tableLength = lines.slice(tableStart + 1).findIndex((line) => line.startsWith('['));
    const tableEnd = tableLength === -1 ? lines.length : tableStart + 1 + tableLength;
    const versionLine = lines.findIndex(
      (line, index) =>
        tableStart !== -1 &&
        index > tableStart &&
        index < tableEnd &&
        pythonVersionLinePattern.test(line),
    );
    if (versionLine === -1) {
      return;
    }
    lines[versionLine] = (lines[versionLine] ?? '').replace(
      pythonVersionLinePattern,
      (_line: string, before: string, after: string) => `${before}${version}${after}`,
    );
    await writeFile(path, lines.join('\n'));
  }
}
