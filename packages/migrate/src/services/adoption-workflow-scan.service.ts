import { DiagnosticSeverity } from '@stainlex/diagnostics';
import { hostedStainlessIdentifiers } from '@stainlex/repo';

import {
  hostedReferenceCode,
  hostedReferenceFix,
  redactedPathSegment,
  scannedWorkflowDirectory,
} from '../constants/adoption-workflow-scan.constant.js';
import type { IAdoptionWorkflowScanParts } from '../interfaces/i-adoption-workflow-scan-parts.js';
import type { IAdoptionWorkflowScanRequest } from '../interfaces/i-adoption-workflow-scan-request.js';

/**
 * Step 8 of `stainlex adopt` (F46 acceptance 5, M7 design §3.3): finds the hosted Stainless names
 * in the repository's custom workflows, which adoption may not rewrite.
 *
 * @remarks
 * - **Generated workflows change only through G1.** T1 is stainlex output and holds no hosted name,
 *   so a line `generated` wrote is replaced when G1 is integrated, and this step leaves it alone.
 * - **Custom code is C0 = diff(G0, N0).** Every line N0 adds over G0 under `.github/` is custom: a
 *   whole workflow the customer wrote, or a line they added to a generated one. A custom line naming
 *   a hosted identifier raises `Adoption/HostedReferenceInCustomCode` (Error) once, at its file and
 *   line, however many names it holds. Reading the added lines rather than whole files outside G0's
 *   tree is a stainlex-own choice (UNCONFIRMED): it also catches a customer edit to a generated
 *   workflow, which would otherwise survive into N1.
 * - **Only `.github/`**, the tree F46 acceptance 5's check runs over, so `CHANGELOG.md` history is
 *   never scanned. A binary file is skipped, as that check skips one.
 * - The names come from `hostedStainlessIdentifiers`, the one allowed constants file (P8), and are
 *   matched case-insensitively, as the check matches them. The message names the file and line
 *   only, and prints any path segment that itself names a hosted identifier as `<hosted name>`, so
 *   no hosted name reaches the output.
 * - Git runs in the scratch clone only (P5). Files are visited in ordinal order (P3).
 */
export class AdoptionWorkflowScanService {
  /**
   * @param parts - git, read in the scratch clone.
   */
  constructor(private readonly parts: IAdoptionWorkflowScanParts) {}

  /**
   * Raises `Adoption/HostedReferenceInCustomCode` at each custom line under `.github/` that names
   * a hosted Stainless identifier.
   *
   * @param request - the scratch clone, its layout and the collector.
   * @returns once every custom line is read.
   * @throws GitCommandFailedException when git cannot read the clone.
   */
  async scan(request: IAdoptionWorkflowScanRequest): Promise<void> {
    const { repositoryPath, layout, collector } = request;
    const { gitRepositoryService } = this.parts;
    const [generatedCommit, integratedCommit] = await Promise.all([
      gitRepositoryService.resolveRevision(repositoryPath, layout.generatedRef),
      gitRepositoryService.resolveRevision(repositoryPath, layout.integratedRef),
    ]);
    const addedLines = await gitRepositoryService.clones.listAddedLines(
      repositoryPath,
      generatedCommit,
      integratedCommit,
      scannedWorkflowDirectory,
    );
    for (const { path, line, text } of addedLines) {
      if (this.namesHostedIdentifier(text)) {
        collector.add({
          code: hostedReferenceCode,
          severity: DiagnosticSeverity.error,
          message: `${this.redactPath(path)}:${String(line)} names a hosted Stainless identifier in custom code outside the generated tree, which adoption may not rewrite.`,
          location: { spec: null, config: null, surface: null },
          target: null,
          fix: hostedReferenceFix,
        });
      }
    }
  }

  /**
   * Tells whether text names a hosted Stainless identifier, in any case.
   *
   * @param text - a line or a path segment.
   * @returns whether any of `hostedStainlessIdentifiers` occurs in it.
   */
  private namesHostedIdentifier(text: string): boolean {
    const lowerText = text.toLowerCase();
    return hostedStainlessIdentifiers.some((identifier) => lowerText.includes(identifier));
  }

  /**
   * Prints a repo-relative path with every segment that names a hosted identifier redacted.
   *
   * @param path - the `/`-separated path.
   * @returns the path, each such segment replaced by {@link redactedPathSegment}.
   */
  private redactPath(path: string): string {
    return path
      .split('/')
      .map((segment) => (this.namesHostedIdentifier(segment) ? redactedPathSegment : segment))
      .join('/');
  }
}
