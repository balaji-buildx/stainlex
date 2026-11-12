import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ISkippableTargetConfig, ITargetsConfig } from '@stainlex/config';
import { type DiagnosticCollector, DomainException } from '@stainlex/diagnostics';
import { generatedBranch, productionRemote } from '@stainlex/repo';

import type { IIntegrationClone } from '../interfaces/i-integration-clone.js';
import type { IIntegrationParts } from '../interfaces/i-integration-parts.js';
import type { IIntegrationRun } from '../interfaces/i-integration-run.js';
import type { ITargetBuildInputs } from '../interfaces/i-target-build-inputs.js';
import type { ITargetsOutcome } from '../interfaces/i-targets-outcome.js';
import type { IWrittenTarget } from '../interfaces/i-written-target.js';

/**
 * `build --integrate` (F37): builds each target into a scratch directory, then commits the result
 * onto the clone's `generated` branch, and pushes that branch when asked.
 *
 * @remarks
 * - This is the D37 change in one place. A plain `build` replaces the output path and refuses one
 *   that holds `.git`; with `--integrate` the output path must be a clone of the target's
 *   `production_repo`, and the build never writes there. `generated` moves through a scratch
 *   `git worktree`, so the clone's checkout, index and every other branch stay as they were, and
 *   nothing reaches the integrated or release branch (P5).
 * - Every clone is checked before anything is built, so a wrong one writes nothing.
 * - A target whose checks pass is committed even when a later target fails; the failure is
 *   reported beside it, as in a plain build. A commit that fails stops the rest, and the targets
 *   not committed are reported as not written.
 * - The scratch root is removed on every path.
 */
export class IntegrationService {
  /**
   * @param parts - the target build, the clone check, the commit, git and the version.
   */
  constructor(private readonly parts: IIntegrationParts) {}

  /**
   * Builds and checks the targets in a scratch directory and commits each onto `generated`.
   *
   * @param inputs - the write-targets stage's inputs, whose output paths are the clones.
   * @param isPushing - `--push`: push `generated` to `origin` after each commit, fast-forward only.
   * @param collector - receives the build's findings and one `Repo/KeepFileKept` note per kept path.
   * @returns the targets committed, reported at their clone's path; the targets not written; and the
   *   deliberate failure that stopped the run, if any. A target whose output is identical to
   *   `generated`'s tip counts as written and commits nothing.
   * @throws Error for an internal fault, which is not a deliberate failure.
   */
  async integrate(
    inputs: ITargetBuildInputs,
    isPushing: boolean,
    collector: DiagnosticCollector,
  ): Promise<ITargetsOutcome> {
    const scratchRoot = await mkdtemp(join(tmpdir(), 'stainlex-integrate-'));
    try {
      const clones = this.listClones(inputs, scratchRoot.replaceAll('\\', '/'));
      for (const { target, outputPath, productionRepo } of clones) {
        await this.parts.productionCloneService.assertClone({ target, outputPath, productionRepo });
      }
      const built = await this.parts.targetBuildService.buildTargets(
        { ...inputs, targetOutputPaths: this.toScratchOutputPaths(inputs, clones) },
        collector,
      );
      return await this.commitBuilt(built, { inputs, clones, isPushing, collector });
    } catch (error) {
      if (error instanceof DomainException) {
        return { writtenTargets: [], failedTargets: [], error };
      }
      throw error;
    } finally {
      await rm(scratchRoot, { recursive: true, force: true });
    }
  }

  /**
   * Lists the targets that will be built and have an output path, in the workspace's order.
   *
   * @param inputs - the stage's inputs.
   * @param scratchRoot - the run's scratch root, POSIX.
   * @returns each one's clone, scratch path, `production_repo` and `keep_files`. A target without
   *   an output path is left out: the build stage reports it as a missing output path.
   */
  private listClones(inputs: ITargetBuildInputs, scratchRoot: string): IIntegrationClone[] {
    return inputs.targetOutputPaths
      .filter(
        ({ target }) =>
          inputs.enabledTargets.includes(target) &&
          this.parts.shippedTargets.includes(target) &&
          !inputs.blockedTargets.includes(target),
      )
      .map(({ target, outputPath }) => {
        const targetBlock = this.readTargetBlock(inputs.config.targets ?? {}, target);
        return {
          target,
          outputPath,
          scratchPath: `${scratchRoot}/${target}`,
          productionRepo: targetBlock?.production_repo ?? null,
          keepFiles: targetBlock?.keep_files ?? [],
        };
      });
  }

  /**
   * Reads one target's block from the config's `targets` section.
   *
   * @param targets - the config's `targets` section.
   * @param target - the target's name.
   * @returns its block, or `undefined` when the config does not list it.
   */
  private readTargetBlock(
    targets: ITargetsConfig,
    target: string,
  ): ISkippableTargetConfig | undefined {
    return this.isListedTarget(targets, target) ? targets[target] : undefined;
  }

  /**
   * Tells whether the `targets` section holds a block under a name.
   *
   * @param targets - the config's `targets` section.
   * @param name - a target name.
   * @returns whether it is one of the section's keys, which narrows the name to them.
   */
  private isListedTarget(targets: ITargetsConfig, name: string): name is keyof ITargetsConfig {
    return Object.hasOwn(targets, name);
  }

  /**
   * Points each clone's target at its scratch path, and leaves the other targets' paths as they are.
   *
   * @param inputs - the stage's inputs.
   * @param clones - the targets to integrate.
   * @returns the output paths the build stage writes to.
   */
  private toScratchOutputPaths(
    inputs: ITargetBuildInputs,
    clones: readonly IIntegrationClone[],
  ): ITargetBuildInputs['targetOutputPaths'] {
    return inputs.targetOutputPaths.map((entry) => {
      const clone = clones.find(({ target }) => target === entry.target);
      return clone === undefined ? entry : { target: entry.target, outputPath: clone.scratchPath };
    });
  }

  /**
   * Commits each built target onto its clone, in the order they were built.
   *
   * @param built - how the build stage ended, with every target at its scratch path.
   * @param run - the clones, the model's hashes, `--push` and the collector.
   * @returns the build's outcome with each written target's path set to its clone, and, when a
   *   commit or push failed, that failure and the targets it left uncommitted as not written.
   */
  private async commitBuilt(
    built: ITargetsOutcome,
    run: IIntegrationRun,
  ): Promise<ITargetsOutcome> {
    const writtenTargets: IWrittenTarget[] = [];
    for (const [index, written] of built.writtenTargets.entries()) {
      const clone = run.clones.find(({ target }) => target === written.target);
      if (clone === undefined) {
        throw new Error(`The ${written.target} target was built but has no clone to commit onto.`);
      }
      try {
        await this.commitOne(clone, run);
      } catch (error) {
        if (!(error instanceof DomainException)) {
          throw error;
        }
        const uncommitted = built.writtenTargets.slice(index).map(({ target }) => target);
        return { writtenTargets, failedTargets: [...built.failedTargets, ...uncommitted], error };
      }
      writtenTargets.push({ ...written, outputPath: clone.outputPath });
    }
    return { ...built, writtenTargets };
  }

  /**
   * Commits one built target onto `generated`, and pushes it under `--push`.
   *
   * @param clone - the target, its clone and its scratch directory.
   * @param run - the model's hashes, `--push` and the collector.
   */
  private async commitOne(clone: IIntegrationClone, run: IIntegrationRun): Promise<void> {
    await this.parts.generatedCommitService.commit(
      {
        repositoryPath: clone.outputPath,
        branch: generatedBranch,
        treeDirectory: clone.scratchPath,
        target: clone.target,
        keepFiles: clone.keepFiles,
        specHash: run.inputs.model.specHash,
        configHash: run.inputs.model.configHash,
        generatorVersion: this.parts.generatorVersion,
      },
      run.collector,
    );
    if (run.isPushing) {
      await this.parts.gitRepositoryService.pushFastForward(clone.outputPath, productionRemote, [
        generatedBranch,
      ]);
    }
  }
}
