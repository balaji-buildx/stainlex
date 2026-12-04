import { cp, mkdir, readFile, realpath, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { isJsonValue, stainlexDirectoryName } from '@stainlex/config';

import { shortHashLength } from '../constants/adoption-layout.constant.js';
import { isAdoptionRecord } from '../constants/adoption-record-guard.constant.js';
import {
  adoptionDirectoryName,
  adoptionRecordFileName,
  configRepositoryRef,
  mirrorSuffixPattern,
  scratchDataDirectory,
  scratchInputsDirectoryName,
  scratchOutputDirectoryName,
} from '../constants/adoption-workspace.constant.js';
import { AdoptionRecordMissingException } from '../exceptions/adoption-record-missing.exception.js';
import { AdoptionWorkspaceUnavailableException } from '../exceptions/adoption-workspace-unavailable.exception.js';
import type { IAdoptionRecord } from '../interfaces/i-adoption-record.js';
import type { IAdoptionRegeneration } from '../interfaces/i-adoption-regeneration.js';
import type { IAdoptionTreeRequest } from '../interfaces/i-adoption-tree-request.js';
import type { IAdoptionWorkspace } from '../interfaces/i-adoption-workspace.js';
import type { IAdoptionWorkspaceParts } from '../interfaces/i-adoption-workspace-parts.js';
import type { IAdoptionWorkspaceRequest } from '../interfaces/i-adoption-workspace-request.js';

/**
 * The scratch clone of `stainlex adopt` (F46, M7 design §3.3, decision 2): makes it, writes T1
 * into it, and deletes it, which is the rollback before `--push`.
 *
 * @remarks
 * - The clone is `<start>/.stainlex/adopt/<repo-name>/`, where `<start>` is where stainlex was run
 *   and `<repo-name>` the repository's directory name without a mirror's `.git`. Both choices are
 *   stainlex's own, UNCONFIRMED.
 * - It is refused when it exists (an earlier run's output: delete it to roll back), and when it
 *   would lie inside the working tree of the repository being adopted or of the config repository,
 *   given in any form git accepts (the working tree, `<name>/.git`, a bare directory), where it
 *   would change that repository's status (P5). Creating the directory is the existence check, so
 *   two runs cannot share it.
 * - The clone holds every ref of the user's repository, verbatim, and the config repository's
 *   `HEAD` under {@link configRepositoryRef}. The user's repositories are read only by those
 *   fetches; nothing is written to them.
 * - T1 is the chosen target's build output in the clone's working tree, with `HEAD` detached and
 *   the index at G0, so the clone's status is the drift D = diff(G0, T1); the manifest version is
 *   then written into the release-managed paths.
 */
export class AdoptionWorkspaceService {
  /**
   * @param parts - the git service and the release-managed path writer.
   */
  constructor(private readonly parts: IAdoptionWorkspaceParts) {}

  /**
   * Makes the scratch clone.
   *
   * @param request - the repository, where stainlex was run and the config repository.
   * @returns the clone and its paths.
   * @throws AdoptionWorkspaceUnavailableException when the clone exists or would lie inside the
   *   working tree of the repository or of the config repository; nothing is created then.
   * @throws GitCommandFailedException when either repository cannot be read: before anything is
   *   created when the path is not a repository, else the clone is deleted.
   */
  async createScratchClone(request: IAdoptionWorkspaceRequest): Promise<IAdoptionWorkspace> {
    const { sourcePath, startDirectory, configRepositoryPath } = request;
    const adoptRoot = join(startDirectory, stainlexDirectoryName, adoptionDirectoryName);
    const clonePath = join(adoptRoot, this.toRepositoryName(sourcePath));
    for (const repositoryPath of [sourcePath, configRepositoryPath]) {
      if (repositoryPath !== null) {
        await this.assertOutsideRepository(repositoryPath, startDirectory, clonePath);
      }
    }
    const createdRoot = await this.createAdoptRoot(adoptRoot);
    await this.createCloneDirectory(clonePath);
    const workspace = this.toWorkspace(sourcePath, clonePath, createdRoot, configRepositoryPath);
    try {
      await this.fillClone(workspace, configRepositoryPath);
    } catch (error) {
      // The fetch's failure is what the user must see; a clone a failed delete leaves behind is
      // named, with the delete hint, by the next run's refusal.
      await this.rollback(workspace).catch(() => undefined);
      throw error;
    }
    return workspace;
  }

  /**
   * Writes T1: the target's build output in the clone's working tree over G0's index, then the
   * manifest version into the release-managed paths.
   *
   * @param request - the clone, its layout, the target built and the collector.
   * @returns the regeneration, with the version written.
   * @throws ReleaseFileInvalidException when the integrated branch's release files cannot be read.
   * @throws GitCommandFailedException when git cannot write the clone.
   */
  async writeRegeneratedTree(request: IAdoptionTreeRequest): Promise<IAdoptionRegeneration> {
    const { workspace, layout, target, collector } = request;
    const { clonePath } = workspace;
    const generatedTip = await this.parts.gitRepositoryService.resolveRevision(
      clonePath,
      layout.generatedRef,
    );
    await this.parts.gitRepositoryService.clones.detachAt(clonePath, generatedTip);
    await cp(join(workspace.outputRoot, target), clonePath, { recursive: true });
    const manifestVersion = await this.parts.adoptionReleasePathService.writeManifestVersion({
      repositoryPath: clonePath,
      layout,
      collector,
    });
    return {
      target,
      clonePath,
      manifestVersion,
      detail: `T1 is target ${target}, written over G0 (${generatedTip.slice(0, shortHashLength)}) in ${clonePath}${manifestVersion === null ? ', with no manifest version to write' : `, at manifest version ${manifestVersion}`}`,
    };
  }

  /**
   * Deletes the scratch clone: the rollback before `--push` (M7 appendix §C). Nothing else changed.
   *
   * @param workspace - the clone {@link createScratchClone} made; no other path is ever deleted,
   *   apart from `.stainlex/adopt/` and `.stainlex/` above it when this run created them and they
   *   are left empty. A `.stainlex/` that existed before, even empty, is kept.
   * @returns once the directory is gone.
   * @throws Error from the file system when the clone cannot be deleted, after a few retries for a
   *   file another process holds open (an indexer or virus scanner on Windows).
   */
  async rollback(workspace: IAdoptionWorkspace): Promise<void> {
    const { clonePath } = workspace;
    await rm(clonePath, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    const { createdRoot } = workspace;
    const adoptRoot = dirname(clonePath);
    // The two candidates are `createdRoot` itself or one level apart from it, so `..` is the only
    // relative path that means "above what this run created".
    const created = [adoptRoot, dirname(adoptRoot)].filter(
      (directory) => createdRoot !== null && relative(createdRoot, directory) !== '..',
    );
    for (const directory of created) {
      // `rmdir` removes only an empty directory: another clone made meanwhile keeps it.
      await rmdir(directory).catch(() => undefined);
    }
  }

  /**
   * Writes the adoption record into the scratch clone's `.git/stainlex/`, replacing any earlier one.
   *
   * @param workspace - the scratch clone.
   * @param record - the target, the integrated branch, the forge repository and step 5's commits.
   * @returns once it is written, as two-space JSON with a final LF.
   */
  async recordAdoption(workspace: IAdoptionWorkspace, record: IAdoptionRecord): Promise<void> {
    const recordPath = this.toRecordPath(workspace.clonePath);
    await mkdir(dirname(recordPath), { recursive: true });
    await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  }

  /**
   * Reopens the scratch clone an earlier run kept, with its adoption record, for `--resume` and
   * `--rollback`. Nothing is created or fetched.
   *
   * @param sourcePath - the user's repository, which names the clone.
   * @param startDirectory - where stainlex was run.
   * @returns the clone, as {@link createScratchClone} described it, and its record.
   * @throws AdoptionRecordMissingException when there is no clone, or no record in it.
   * @remarks The reopened clone never deletes `.stainlex/` itself: `createdRoot` is `null`.
   */
  async reopenScratchClone(
    sourcePath: string,
    startDirectory: string,
  ): Promise<[IAdoptionWorkspace, IAdoptionRecord]> {
    const adoptRoot = join(startDirectory, stainlexDirectoryName, adoptionDirectoryName);
    const clonePath = join(adoptRoot, this.toRepositoryName(sourcePath));
    if ((await stat(clonePath).catch(() => null)) === null) {
      throw new AdoptionRecordMissingException(clonePath, 'there is no scratch clone');
    }
    const text = await readFile(this.toRecordPath(clonePath), 'utf8').catch(() => null);
    if (text === null) {
      throw new AdoptionRecordMissingException(clonePath, 'its run committed no G1');
    }
    const record = this.parseRecord(text);
    if (record === null) {
      throw new AdoptionRecordMissingException(
        clonePath,
        'its adoption record is not one stainlex wrote (truncated or edited)',
      );
    }
    return [this.toWorkspace(sourcePath, clonePath, null, null), record];
  }

  /**
   * Parses an adoption record, refusing text that is not JSON or not a whole record.
   *
   * @param text - the file's text.
   * @returns the record, or `null` when it is not one.
   */
  private parseRecord(text: string): IAdoptionRecord | null {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
    return isJsonValue(parsed) && isAdoptionRecord(parsed) ? parsed : null;
  }

  /**
   * Describes a scratch clone and its paths.
   *
   * @param sourcePath - the user's repository.
   * @param clonePath - the clone's directory.
   * @param createdRoot - the outermost directory this run created, or `null`.
   * @param configRepositoryPath - the config repository, or `null`.
   * @returns the workspace.
   */
  private toWorkspace(
    sourcePath: string,
    clonePath: string,
    createdRoot: string | null,
    configRepositoryPath: string | null,
  ): IAdoptionWorkspace {
    const dataDirectory = join(clonePath, ...scratchDataDirectory);
    return {
      sourcePath,
      clonePath,
      createdRoot,
      outputRoot: join(dataDirectory, scratchOutputDirectoryName),
      inputsRoot: join(dataDirectory, scratchInputsDirectoryName),
      configRevision:
        configRepositoryPath === null
          ? null
          : { repositoryPath: clonePath, revision: configRepositoryRef },
    };
  }

  /**
   * Names the adoption record's file.
   *
   * @param clonePath - the scratch clone.
   * @returns its path under `.git/stainlex/`.
   */
  private toRecordPath(clonePath: string): string {
    return join(clonePath, ...scratchDataDirectory, adoptionRecordFileName);
  }

  /**
   * Creates `.stainlex/adopt/`, and says which directory of it this run created, so a rollback
   * removes only that. `mkdir`'s own answer is not used, because on
   * Windows it comes back in the `\\?\` form, which no other path here compares equal to.
   *
   * @param adoptRoot - `<start>/.stainlex/adopt`.
   * @returns the outermost directory created (`.stainlex/` or `.stainlex/adopt/`), or `null` when
   *   both existed.
   */
  private async createAdoptRoot(adoptRoot: string): Promise<string | null> {
    let createdRoot: string | null = null;
    for (const directory of [dirname(adoptRoot), adoptRoot]) {
      if (createdRoot === null && (await stat(directory).catch(() => null)) === null) {
        createdRoot = directory;
      }
    }
    await mkdir(adoptRoot, { recursive: true });
    return createdRoot;
  }

  /**
   * Creates the clone's directory; creating it is the existence check, so two runs cannot share it.
   *
   * @param clonePath - the clone's directory, whose parent exists.
   * @returns once it is created, empty.
   * @throws AdoptionWorkspaceUnavailableException when it already exists.
   */
  private async createCloneDirectory(clonePath: string): Promise<void> {
    try {
      await mkdir(clonePath);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) {
        throw error;
      }
      throw new AdoptionWorkspaceUnavailableException(
        clonePath,
        'it already exists, from an earlier run; delete it to roll that run back',
      );
    }
  }

  /**
   * Copies every ref of the repository into the empty clone, and the config repository's `HEAD`.
   *
   * @param workspace - the clone.
   * @param configRepositoryPath - the config repository, or `null`.
   * @returns once both are copied.
   */
  private async fillClone(
    workspace: IAdoptionWorkspace,
    configRepositoryPath: string | null,
  ): Promise<void> {
    const { clones } = this.parts.gitRepositoryService;
    await clones.cloneAllRefs(workspace.sourcePath, workspace.clonePath);
    if (configRepositoryPath !== null && workspace.configRevision !== null) {
      await clones.fetchRevision(workspace.clonePath, {
        sourcePath: configRepositoryPath,
        revision: 'HEAD',
        ref: workspace.configRevision.revision,
      });
    }
  }

  /**
   * Refuses a clone that would lie inside a repository adopt reads, the adopted one or the config
   * repository, where it would show in that repository's status (P5, coordinator ruling). The
   * repository is compared by its working tree's top level, so a path given as `<name>/.git` or a
   * subdirectory is refused as the working tree itself; a bare repository by its own directory.
   *
   * @param repositoryPath - the repository as given.
   * @param startDirectory - where stainlex was run, which holds the clone.
   * @param clonePath - the clone's directory, named in the refusal.
   * @throws AdoptionWorkspaceUnavailableException when the start directory is inside the repository.
   * @throws GitCommandFailedException when the path is not a repository.
   */
  private async assertOutsideRepository(
    repositoryPath: string,
    startDirectory: string,
    clonePath: string,
  ): Promise<void> {
    const roots =
      await this.parts.gitRepositoryService.clones.resolveRepositoryRoots(repositoryPath);
    const realStart = await realpath(startDirectory);
    for (const root of [repositoryPath, ...roots]) {
      // A worktree git still lists may be gone (prunable); its path is compared as written.
      const realRoot = await realpath(root).catch(() => resolve(root));
      const fromRoot = relative(realRoot, realStart);
      const isOutside =
        fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot);
      if (!isOutside) {
        throw new AdoptionWorkspaceUnavailableException(
          clonePath,
          `it would lie inside ${root}, the working tree of ${repositoryPath}, and change its status; run stainlex from outside it`,
        );
      }
    }
  }

  /**
   * Names the clone's directory after the repository's.
   *
   * @param sourcePath - the repository: `<name>`, `<name>.git`, or `<name>/.git`.
   * @returns its name, without a mirror's `.git`.
   */
  private toRepositoryName(sourcePath: string): string {
    const name = basename(sourcePath).replace(mirrorSuffixPattern, '');
    return name === '' ? basename(dirname(sourcePath)) : name;
  }
}
