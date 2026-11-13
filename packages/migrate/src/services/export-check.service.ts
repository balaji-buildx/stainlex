import { relative, resolve } from 'node:path';

import { toPosixPath } from '@stainlex/config';
import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import {
  generatedBranch,
  GitCommandFailedException,
  RevisionNotFoundException,
} from '@stainlex/repo';

import {
  apiReferenceName,
  goTestFileSuffix,
  integratedBranchCandidates,
  manualExportItems,
  releaseManifestPath,
  releaseTagPrefix,
  rootVersionPattern,
  testDirectoryName,
} from '../constants/export-check.constant.js';
import type { IExportCheckParts } from '../interfaces/i-export-check-parts.js';
import type { IExportCheckRequest } from '../interfaces/i-export-check-request.js';
import type { IExportCheckResult } from '../interfaces/i-export-check-result.js';
import type { IExportRepository } from '../interfaces/i-export-repository.js';

/**
 * Checks a Stainless export for the items a file or a git ref can show (F46, M7 appendix §B):
 * X1, X2, X3, X5, X6, X7 and X12.
 *
 * @remarks
 * - A missing X1, X2, X6, X7 or X12 item is `Migration/ExportIncomplete` at Error; X3 and X5 at
 *   Warning, because what Stainless lets a customer export is UNCONFIRMED. Each item raises at most
 *   one finding per repository.
 * - X7 also raises `Adoption/GeneratedNotIntegrated` (Fatal), the finding adopt's second
 *   precondition raises. The service never throws on it: every item is checked first, and the
 *   caller reads the collector for the exit code.
 * - A repository that fails X6 is not checked for X7 or X12: they would only repeat the failure.
 * - X4 and X8–X11 are returned as manual lines, never as findings.
 * - UNCONFIRMED, all stainlex's own choices: where a customer keeps the exported transformed spec
 *   (X3), build record (X5) and config repository (X1, whose copy of the config is taken to sit at
 *   the config's own relative path); that an enabled target's spec is the shared spec (X2); that
 *   a mirror needs a `generated` branch, a `next` or `main` branch and a tag (X6); that the release
 *   tag is `v<version>`, observed on the reference SDKs (X12); and that the tests are a root
 *   `tests` directory or a root `*_test.go` file, observed on the TypeScript, Python and Go SDKs
 *   (X12).
 * - Every repository read goes through the repo package's services, on git's object store, so a
 *   bare mirror works.
 */
export class ExportCheckService {
  /**
   * @param parts - the file system and the git services.
   */
  constructor(private readonly parts: IExportCheckParts) {}

  /**
   * Runs every check and records what is missing.
   *
   * @param request - the export to check, and the collector the findings go to.
   * @returns the manual items to list in the report.
   */
  async check(request: IExportCheckRequest): Promise<IExportCheckResult> {
    await this.checkConfig(request);
    this.checkSpecs(request);
    await this.checkExportedFile(request, 'X3', 'transformed spec', request.transformedSpecPath);
    await this.checkExportedFile(request, 'X5', 'build record', request.buildRecordPath);
    for (const repositoryPath of request.repositoryPaths) {
      await this.checkRepository(request, repositoryPath);
    }
    return { manualItems: manualExportItems };
  }

  /**
   * X1: the config is present, parses, and has history where a config repository is given.
   *
   * @param request - the export to check.
   */
  private async checkConfig(request: IExportCheckRequest): Promise<void> {
    const { inputs, classification, configRepository, workspaceRoot } = request;
    let problem: string | null = null;
    if (!(await this.parts.fileSystem.exists(resolve(workspaceRoot, inputs.configPath)))) {
      problem = `${inputs.configPath} is missing`;
    } else if (classification === null) {
      problem = `${inputs.configPath} does not parse`;
    } else if (
      configRepository !== null &&
      !(await this.hasFileAtHead(configRepository.path, configRepository.filePath))
    ) {
      problem = `${configRepository.filePath} has no history in ${this.describePath(request, configRepository.path)}`;
    }
    if (problem !== null) {
      this.recordExportIncomplete(
        request.collector,
        DiagnosticSeverity.error,
        `X1 (config): ${problem}.`,
        null,
      );
    }
  }

  /**
   * X2: a spec resolves for the enabled targets.
   *
   * @param request - the export to check.
   * @remarks
   * Specs are shared by every target, so this is one finding that names the targets, not one each.
   */
  private checkSpecs(request: IExportCheckRequest): void {
    const { inputs, classification } = request;
    const targets = classification?.editions.byTarget.map(({ target }) => target) ?? [];
    if (targets.length === 0 || (inputs.specPaths.length > 0 && inputs.specHash !== null)) {
      return;
    }
    this.recordExportIncomplete(
      request.collector,
      DiagnosticSeverity.error,
      `X2 (spec per target): no spec loaded for ${targets.join(', ')}.`,
      "Export each target's last-built spec and point the config at it.",
    );
  }

  /**
   * X3 and X5: an optional exported file is present.
   *
   * @param request - the export to check.
   * @param item - the item's number.
   * @param label - what the file is.
   * @param path - the file's path relative to the workspace root, or `null` when none was given.
   */
  private async checkExportedFile(
    request: IExportCheckRequest,
    item: string,
    label: string,
    path: string | null,
  ): Promise<void> {
    if (
      path !== null &&
      (await this.parts.fileSystem.exists(resolve(request.workspaceRoot, path)))
    ) {
      return;
    }
    this.recordExportIncomplete(
      request.collector,
      DiagnosticSeverity.warning,
      `${item} (${label}): not in the export.`,
      null,
    );
  }

  /**
   * X6, X7 and X12 for one mirrored repository.
   *
   * @param request - the export to check.
   * @param repositoryPath - the mirror's directory.
   */
  private async checkRepository(
    request: IExportCheckRequest,
    repositoryPath: string,
  ): Promise<void> {
    const { collector } = request;
    const label = this.describePath(request, repositoryPath);
    if (!(await this.isReadableRepository(repositoryPath))) {
      this.recordExportIncomplete(
        collector,
        DiagnosticSeverity.error,
        `X6 (mirror): ${label} is not a readable git repository.`,
        'Clone the repository with `git clone --mirror`.',
      );
      return;
    }
    const integratedRef = await this.findIntegratedRef(repositoryPath);
    const missing = await this.listMissingMirrorParts(repositoryPath, integratedRef);
    if (integratedRef === null || missing.length > 0) {
      this.recordExportIncomplete(
        collector,
        DiagnosticSeverity.error,
        `X6 (mirror): ${label} has no ${missing.join(', no ')}.`,
        'Clone the repository with `git clone --mirror`.',
      );
      return;
    }
    await this.checkIntegration(collector, { path: repositoryPath, label }, integratedRef);
    await this.checkSurfaceSnapshot(collector, { path: repositoryPath, label }, integratedRef);
  }

  /**
   * X7: every `generated` commit is on the integrated branch.
   *
   * @param collector - receives the findings.
   * @param repository - the mirror.
   * @param integratedRef - the integrated branch's full ref.
   */
  private async checkIntegration(
    collector: DiagnosticCollector,
    repository: IExportRepository,
    integratedRef: string,
  ): Promise<void> {
    const pending = await this.parts.gitRepositoryService.history.listUnintegratedCommits(
      repository.path,
      integratedRef,
      `refs/heads/${generatedBranch}`,
    );
    if (pending.length === 0) {
      return;
    }
    const message = `${String(pending.length)} generated commit(s) in ${repository.label} are not on the integrated branch.`;
    this.recordExportIncomplete(
      collector,
      DiagnosticSeverity.error,
      `X7 (conflict PRs): ${message}`,
      'Merge the open conflict PRs in Stainless, or export both conflict branches.',
    );
    collector.add({
      code: 'Adoption/GeneratedNotIntegrated',
      severity: DiagnosticSeverity.fatal,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    });
  }

  /**
   * X12: the tag for the manifest's version exists, with `api.md` and the tests at that tag.
   *
   * @param collector - receives the findings.
   * @param repository - the mirror.
   * @param integratedRef - the integrated branch's full ref.
   */
  private async checkSurfaceSnapshot(
    collector: DiagnosticCollector,
    repository: IExportRepository,
    integratedRef: string,
  ): Promise<void> {
    const { history } = this.parts.gitRepositoryService;
    const manifest = await history.readFileAt(repository.path, integratedRef, releaseManifestPath);
    const version = manifest === null ? undefined : rootVersionPattern.exec(manifest)?.[1];
    let problem: string | null = null;
    if (version === undefined) {
      problem = `${releaseManifestPath} has no root version`;
    } else {
      problem = await this.findTagProblem(repository.path, `${releaseTagPrefix}${version}`);
    }
    if (problem !== null) {
      this.recordExportIncomplete(
        collector,
        DiagnosticSeverity.error,
        `X12 (surface snapshot): ${repository.label}: ${problem}.`,
        'Keep api.md and the test directories at the release tag.',
      );
    }
  }

  /**
   * Finds what is wrong with a release tag, if anything.
   *
   * @param repositoryPath - the mirror's directory.
   * @param tag - the release tag's name.
   * @returns the problem, or `null` when the tag exists with `api.md` and tests at its root.
   */
  private async findTagProblem(repositoryPath: string, tag: string): Promise<string | null> {
    const tagRef = `refs/tags/${tag}`;
    if ((await this.parts.gitBranchService.findTip(repositoryPath, tagRef)) === null) {
      return `the tag ${tag} does not exist`;
    }
    const entries = await this.parts.gitRepositoryService.history.listRootEntries(
      repositoryPath,
      tagRef,
    );
    const missing: string[] = [];
    if (!entries.includes(apiReferenceName)) {
      missing.push(apiReferenceName);
    }
    const hasTests =
      entries.includes(testDirectoryName) ||
      entries.some((entry) => entry.endsWith(goTestFileSuffix));
    if (!hasTests) {
      missing.push(`${testDirectoryName} directory`);
    }
    return missing.length === 0 ? null : `${tag} has no ${missing.join(', no ')}`;
  }

  /**
   * Tells whether git can read a path as a repository.
   *
   * @param repositoryPath - the path given as a mirror.
   * @returns `false` for a path that does not exist or is not a git repository.
   */
  private async isReadableRepository(repositoryPath: string): Promise<boolean> {
    try {
      await this.parts.gitBranchService.findTip(repositoryPath, `refs/heads/${generatedBranch}`);
      return true;
    } catch (error) {
      if (error instanceof GitCommandFailedException) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Finds the integrated branch's full ref.
   *
   * @param repositoryPath - the mirror's directory.
   * @returns `refs/heads/next`, else `refs/heads/main`, else `null`.
   */
  private async findIntegratedRef(repositoryPath: string): Promise<string | null> {
    for (const branch of integratedBranchCandidates) {
      const ref = `refs/heads/${branch}`;
      if ((await this.parts.gitBranchService.findTip(repositoryPath, ref)) !== null) {
        return ref;
      }
    }
    return null;
  }

  /**
   * Lists what a mirror lacks of `generated`, an integrated branch and tags.
   *
   * @param repositoryPath - the mirror's directory.
   * @param integratedRef - the integrated branch's full ref, or `null` when there is none.
   * @returns the missing parts, worded for the finding.
   */
  private async listMissingMirrorParts(
    repositoryPath: string,
    integratedRef: string | null,
  ): Promise<readonly string[]> {
    const [generatedTip, tags] = await Promise.all([
      this.parts.gitBranchService.findTip(repositoryPath, `refs/heads/${generatedBranch}`),
      this.parts.gitRepositoryService.history.listTags(repositoryPath),
    ]);
    const missing: string[] = [];
    if (generatedTip === null) {
      missing.push(`${generatedBranch} branch`);
    }
    if (integratedRef === null) {
      missing.push(`integrated branch (${integratedBranchCandidates.join(' or ')})`);
    }
    if (tags.length === 0) {
      missing.push('tags');
    }
    return missing;
  }

  /**
   * Tells whether the config repository tracks the config file at its head.
   *
   * @param repositoryPath - the config repository's directory.
   * @param filePath - the config file's path from its root.
   * @returns whether the file exists at `HEAD`; `false` for a path that is not a repository, or a
   *   repository with no commit.
   */
  private async hasFileAtHead(repositoryPath: string, filePath: string): Promise<boolean> {
    try {
      const text = await this.parts.gitRepositoryService.history.readFileAt(
        repositoryPath,
        'HEAD',
        filePath,
      );
      return text !== null;
    } catch (error) {
      if (
        error instanceof GitCommandFailedException ||
        error instanceof RevisionNotFoundException
      ) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Names a path as the report prints it: relative to the workspace root, POSIX-separated, so the
   * same export gives the same report wherever it sits on disk (P3).
   *
   * @param request - the export to check.
   * @param path - an absolute path, or one relative to the workspace root.
   * @returns the path relative to the workspace root.
   */
  private describePath(request: IExportCheckRequest, path: string): string {
    return toPosixPath(relative(request.workspaceRoot, resolve(request.workspaceRoot, path)));
  }

  /**
   * Records one `Migration/ExportIncomplete`.
   *
   * @param collector - receives it.
   * @param severity - Error, or Warning for X3 and X5.
   * @param message - the finding, starting with the item's number.
   * @param fix - a suggested step, or `null`.
   */
  private recordExportIncomplete(
    collector: DiagnosticCollector,
    severity: DiagnosticSeverity,
    message: string,
    fix: string | null,
  ): void {
    collector.add({
      code: 'Migration/ExportIncomplete',
      severity,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix,
    });
  }
}
