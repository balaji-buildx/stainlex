import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import {
  foreignGeneratorBranchPrefixes,
  foreignGeneratorStatsFile,
  generatedBranch,
} from '@stainlex/repo';
import { releaseBranchPrefix } from '@stainlex/release';

import {
  mergeConflictBranches,
  releasePleaseConfigPath,
  scriptsDirectory,
  statsFileName,
  stlcCrossCheckLine,
  stlcWorkflowPrefix,
  stlcWorkspaceFile,
  workflowsDirectory,
  workingBranchPrefixes,
} from '../constants/adoption-layout.constant.js';
import {
  integratedBranchCandidates,
  releaseManifestPath,
} from '../constants/export-check.constant.js';
import { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';
import type { IAdoptionIntegratedBranch } from '../interfaces/i-adoption-integrated-branch.js';
import type { IAdoptionLayout } from '../interfaces/i-adoption-layout.js';
import type { IAdoptionLayoutParts } from '../interfaces/i-adoption-layout-parts.js';
import type { IAdoptionLayoutRequest } from '../interfaces/i-adoption-layout-request.js';
import type { IAdoptionLayoutSignals } from '../interfaces/i-adoption-layout-signals.js';
import type { IAdoptionRun } from '../interfaces/i-adoption-run.js';
import type { IAdoptionStatsFile } from '../interfaces/i-adoption-stats-file.js';

/** A branch's short name, from `refs/heads/<name>` or `refs/remotes/<remote>/<name>`. */
const branchRefPattern = /^refs\/(?:heads|remotes\/[^/]+)\/(.+)$/;

/** One `key: value` line of `.stats.yml`. */
const statsLinePattern = /^([a-z_]+):[ \t]*(.+?)[ \t]*$/gm;

/**
 * Step 0 of `stainlex adopt` (F46, repo adoption §1): reads the repo's detection signals and picks
 * its layout variant, or refuses it.
 *
 * @remarks
 * - Every read goes through `GitRepositoryService` on git's ref and object stores: nothing is
 *   fetched, cloned or written, so a bare mirror, a clone and a scratch clone all work. Branches are
 *   read as local heads and as remote-tracking refs, heads first.
 * - Refusals, both Fatal and each raised once: `Adoption/ForeignGenerator` for another generator's
 *   markers (the stats file and branch prefixes in the hosted-identifiers constants), checked first so a repo another generator took
 *   over is not also reported as lacking a layout; `Adoption/NotStainlessLayout` for a repo with no
 *   `generated` branch or no integrated branch (`next`, else `main`).
 * - The variant is the first of: never linked (the integrated branch is not `next`), partly migrated
 *   (a `.github/workflows/stlc-*` file), stlc (`stainless/workspace.json`), hashes present
 *   (`openapi_spec_hash` and `config_hash` in `.stats.yml`), plain. The order and the stlc and
 *   partly-migrated signals are stainlex's own choice and UNCONFIRMED: only the observations cited
 *   on the constants support them, and a one-line `.stats.yml` is what both plain and stlc repos have.
 * - Not detected: commits authored by the Stainless bot (task 618 reads them through the hosted
 *   identifiers) and the customer-owned release bot (visible only through the GitHub API).
 */
export class AdoptionLayoutService {
  /**
   * @param parts - the git service the repo is read through.
   */
  constructor(private readonly parts: IAdoptionLayoutParts) {}

  /**
   * Detects a repo's layout, or records why it is refused.
   *
   * @param request - the repository to read and the collector the refusals go to.
   * @returns the run with its layout step; `layout` is `null` when the repo was refused.
   * @throws GitCommandFailedException when `repositoryPath` is not a readable git repository.
   */
  async detect(request: IAdoptionLayoutRequest): Promise<IAdoptionRun> {
    const { repositoryPath, collector } = request;
    const refs = await this.parts.gitRepositoryService.history.listBranchRefs(repositoryPath);
    const refByName = this.indexBranchRefs(refs);
    const generatedRef = refByName.get(generatedBranch) ?? null;
    const integrated = this.findIntegratedBranch(refByName);
    const foreignMarker = await this.findForeignMarker(repositoryPath, refByName, [
      generatedRef,
      integrated?.ref ?? null,
    ]);
    if (foreignMarker !== null) {
      this.refuse(
        collector,
        'Adoption/ForeignGenerator',
        `The repository carries ${foreignMarker}, which another generator writes: no baseline can be rebuilt from the exported config.`,
      );
      return { layout: null, preconditions: null, inputPinning: null, regeneration: null };
    }
    if (generatedRef === null || integrated === null) {
      this.refuse(
        collector,
        'Adoption/NotStainlessLayout',
        `The repository has no ${this.describeMissing(generatedRef === null, integrated === null)}.`,
      );
      return { layout: null, preconditions: null, inputPinning: null, regeneration: null };
    }
    const signals = await this.readSignals(repositoryPath, generatedRef, integrated, [
      ...refByName.keys(),
    ]);
    return {
      layout: this.toLayout(signals),
      preconditions: null,
      inputPinning: null,
      regeneration: null,
    };
  }

  /**
   * Maps each branch's short name to the ref to read it through, local heads before remote-tracking
   * refs.
   *
   * @param refs - every branch ref, sorted.
   * @returns the map, in ref order.
   */
  private indexBranchRefs(refs: readonly string[]): ReadonlyMap<string, string> {
    const refByName = new Map<string, string>();
    const heads = refs.filter((ref) => ref.startsWith('refs/heads/'));
    const remotes = refs.filter((ref) => !ref.startsWith('refs/heads/'));
    for (const ref of [...heads, ...remotes]) {
      const name = branchRefPattern.exec(ref)?.[1];
      if (name !== undefined && !refByName.has(name)) {
        refByName.set(name, ref);
      }
    }
    return refByName;
  }

  /**
   * Finds the integrated branch: `next` when production was linked, else `main`.
   *
   * @param refByName - the branches by short name.
   * @returns the branch, or `null` when neither exists.
   */
  private findIntegratedBranch(
    refByName: ReadonlyMap<string, string>,
  ): IAdoptionIntegratedBranch | null {
    for (const name of integratedBranchCandidates) {
      const ref = refByName.get(name);
      if (ref !== undefined) {
        return { name, ref };
      }
    }
    return null;
  }

  /**
   * Finds what shows another generator took the repo over.
   *
   * @param repositoryPath - the repository.
   * @param refByName - the branches by short name.
   * @param tipRefs - the refs whose root is searched for the stats file; `null` ones are skipped.
   * @returns a description of the first marker found, or `null` when there is none.
   */
  private async findForeignMarker(
    repositoryPath: string,
    refByName: ReadonlyMap<string, string>,
    tipRefs: ReadonlyArray<string | null>,
  ): Promise<string | null> {
    for (const name of refByName.keys()) {
      if (foreignGeneratorBranchPrefixes.some((prefix) => name.startsWith(prefix))) {
        return `the branch ${name}`;
      }
    }
    const { history } = this.parts.gitRepositoryService;
    for (const ref of tipRefs) {
      if (
        ref !== null &&
        (await history.listRootEntries(repositoryPath, ref)).includes(foreignGeneratorStatsFile)
      ) {
        return foreignGeneratorStatsFile;
      }
    }
    return null;
  }

  /**
   * Words the missing parts of a repo that has no Stainless layout.
   *
   * @param isGeneratedMissing - whether there is no `generated` branch.
   * @param isIntegratedMissing - whether there is no integrated branch.
   * @returns the parts, joined for one sentence.
   */
  private describeMissing(isGeneratedMissing: boolean, isIntegratedMissing: boolean): string {
    const missing: string[] = [];
    if (isGeneratedMissing) {
      missing.push(`${generatedBranch} branch`);
    }
    if (isIntegratedMissing) {
      missing.push(`integrated branch (${integratedBranchCandidates.join(' or ')})`);
    }
    return missing.join(' and no ');
  }

  /**
   * Raises one Fatal refusal.
   *
   * @param collector - receives it.
   * @param code - `Adoption/ForeignGenerator` or `Adoption/NotStainlessLayout`.
   * @param message - the sentence.
   */
  private refuse(collector: DiagnosticCollector, code: string, message: string): void {
    collector.add({
      code,
      severity: DiagnosticSeverity.fatal,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    });
  }

  /**
   * Reads every detection signal of repo adoption §1 that git's stores can show.
   *
   * @param repositoryPath - the repository.
   * @param generatedRef - the ref of `generated`, where the stats file is read.
   * @param integrated - the integrated branch, where everything else is read.
   * @param branchNames - every branch's short name.
   * @returns the signals.
   */
  private async readSignals(
    repositoryPath: string,
    generatedRef: string,
    integrated: IAdoptionIntegratedBranch,
    branchNames: readonly string[],
  ): Promise<IAdoptionLayoutSignals> {
    const { history } = this.parts.gitRepositoryService;
    const [statsText, config, manifest, scripts, workflows, workspace] = await Promise.all([
      history.readFileAt(repositoryPath, generatedRef, statsFileName),
      history.readFileAt(repositoryPath, integrated.ref, releasePleaseConfigPath),
      history.readFileAt(repositoryPath, integrated.ref, releaseManifestPath),
      history.listDirectoryEntries(repositoryPath, integrated.ref, scriptsDirectory),
      history.listDirectoryEntries(repositoryPath, integrated.ref, workflowsDirectory),
      history.readFileAt(repositoryPath, integrated.ref, stlcWorkspaceFile),
    ]);
    return {
      generatedRef,
      integratedRef: integrated.ref,
      integratedBranch: integrated.name,
      stats: statsText === null ? null : this.parseStats(statsText),
      hasReleasePleaseConfig: config !== null,
      hasReleasePleaseManifest: manifest !== null,
      releaseBranches: branchNames.filter((name) => name.startsWith(releaseBranchPrefix)).sort(),
      workingBranches: branchNames
        .filter(
          (name) =>
            mergeConflictBranches.includes(name) ||
            workingBranchPrefixes.some((prefix) => name.startsWith(prefix)),
        )
        .sort(),
      scripts,
      workflows,
      hasStlcWorkspace: workspace !== null,
    };
  }

  /**
   * Reads the keys adoption cares about from a flat `.stats.yml`.
   *
   * @param text - the file.
   * @returns the keys; a missing key is `null`.
   */
  private parseStats(text: string): IAdoptionStatsFile {
    const values = new Map<string, string>(
      Array.from(text.matchAll(statsLinePattern), ([, key = '', value = '']) => [key, value]),
    );
    const endpoints = Number(values.get('configured_endpoints'));
    return {
      configuredEndpoints: Number.isInteger(endpoints) ? endpoints : null,
      openapiSpecUrl: values.get('openapi_spec_url') ?? null,
      openapiSpecHash: values.get('openapi_spec_hash') ?? null,
      configHash: values.get('config_hash') ?? null,
    };
  }

  /**
   * Tells whether the stats file holds both hashes.
   *
   * @param stats - the stats file, or `null` when there is none.
   * @returns `true` when `openapi_spec_hash` and `config_hash` are both there.
   */
  private hasBothHashes(stats: IAdoptionStatsFile | null): boolean {
    return [stats?.openapiSpecHash, stats?.configHash].every((hash) => typeof hash === 'string');
  }

  /**
   * Picks the variant the signals show, and adds the stlc cross-check line.
   *
   * @param signals - what was read.
   * @returns the layout step's result.
   */
  private toLayout(signals: IAdoptionLayoutSignals): IAdoptionLayout {
    const [linkedBranch] = integratedBranchCandidates;
    let variant = AdoptionLayoutVariant.plain;
    if (signals.integratedBranch !== linkedBranch) {
      variant = AdoptionLayoutVariant.neverLinked;
    } else if (signals.workflows.some((name) => name.startsWith(stlcWorkflowPrefix))) {
      variant = AdoptionLayoutVariant.partlyMigrated;
    } else if (signals.hasStlcWorkspace) {
      variant = AdoptionLayoutVariant.stlc;
    } else if (this.hasBothHashes(signals.stats)) {
      variant = AdoptionLayoutVariant.hashesPresent;
    }
    return {
      ...signals,
      variant,
      stlcCrossCheckLine: variant === AdoptionLayoutVariant.stlc ? stlcCrossCheckLine : null,
    };
  }
}
