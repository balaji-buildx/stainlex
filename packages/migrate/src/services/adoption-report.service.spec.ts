import { DiagnosticSeverity, FailOnPolicyService, type IDiagnostic } from '@stainlex/diagnostics';
import { hostedStainlessIdentifiers, type IHunkFingerprint } from '@stainlex/repo';
import { SurfaceChangeKind } from '@stainlex/surface';
import { describe, expect, it } from 'vitest';

import { AdoptionCheckOutcome } from '../enums/adoption-check-outcome.enum.js';
import { AdoptionLayoutVariant } from '../enums/adoption-layout-variant.enum.js';
import { AdoptionRungOutcome } from '../enums/adoption-rung-outcome.enum.js';
import { DriftClass } from '../enums/drift-class.enum.js';
import { HostedServiceStatus } from '../enums/hosted-service-status.enum.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import type { IAdoptionReportRequest } from '../interfaces/i-adoption-report-request.js';
import { AdoptionReportService } from './adoption-report.service.js';
import { MigrationReportService } from './migration-report.service.js';

const service = new AdoptionReportService(new MigrationReportService(new FailOnPolicyService()));

/** A hunk of `path`, told apart from the others by its id. */
function hunkOf(path: string, patchId: string): IHunkFingerprint {
  return { path, patchId, oldRange: null };
}

/** A diagnostic with no location, as every adoption step raises them. */
function diagnosticAt(code: string, severity: DiagnosticSeverity): IDiagnostic {
  return {
    code,
    severity,
    message: `${code} was raised`,
    location: { spec: null, config: null, surface: null },
    target: null,
    fix: null,
  };
}

/** A run that got to every step, with a clean repository and one public difference. */
function fullRequest(): IAdoptionReportRequest {
  return {
    run: {
      layout: {
        variant: AdoptionLayoutVariant.plain,
        stlcCrossCheckLine: null,
        generatedRef: 'generated',
        integratedRef: 'next',
        integratedBranch: 'next',
        stats: null,
        hasReleasePleaseConfig: true,
        hasReleasePleaseManifest: true,
        releaseBranches: [],
        workingBranches: [],
        scripts: [],
        workflows: [],
        hasStlcWorkspace: false,
      },
      preconditions: { refusal: null, manualSteps: ['Check the App has lost write access.'] },
      inputPinning: {
        isPinned: true,
        rungs: [{ rung: 2, outcome: AdoptionRungOutcome.pinned, detail: 'Both hashes match' }],
      },
      regeneration: {
        target: 'typescript',
        clonePath: null,
        manifestVersion: '1.4.0',
        detail: 'T1',
      },
    },
    drift: {
      surfaceChanges: [
        {
          kind: SurfaceChangeKind.removed,
          path: 'Client.old',
          renamedFrom: null,
          base: null,
          head: null,
        },
      ],
      paths: [
        { path: 'src/a.ts', driftClass: DriftClass.cosmetic },
        { path: 'src/b.ts', driftClass: DriftClass.publicSurface },
        { path: 'scripts/mock', driftClass: DriftClass.scaffolding },
      ],
      parityDifferences: [
        {
          check: ParityCheckKind.compiledTests,
          subject: 'tests/a.test.ts',
          detail: 'fails on the new SDK',
        },
      ],
      hasPublicDrift: true,
    },
    driftHunks: [
      hunkOf('src/a.ts', '1'),
      hunkOf('src/b.ts', '2'),
      hunkOf('src/b.ts', '3'),
      hunkOf('scripts/mock', '4'),
    ],
    invariant: {
      isHeld: true,
      driftMismatchPaths: [],
      customCodeChangedPaths: [],
      exemptHunks: [hunkOf('src/a.ts', '5')],
      absorbedHunks: [],
    },
    releaseState: { version: '1.4.0', config: null, stalePullRequestIds: ['7'] },
    openReleasePullRequests: [
      { id: '7', title: 'release: 1.4.1', openedAt: new Date(0) },
      { id: '9', title: 'release: 1.4.2', openedAt: new Date(1) },
    ],
    diagnostics: [diagnosticAt('Adoption/PublicSurfaceDrift', DiagnosticSeverity.error)],
  };
}

/** A run the layout step refused: nothing after it ran. */
function refusedRequest(): IAdoptionReportRequest {
  return {
    run: { layout: null, preconditions: null, inputPinning: null, regeneration: null },
    drift: null,
    driftHunks: [],
    invariant: null,
    releaseState: null,
    openReleasePullRequests: [],
    diagnostics: [diagnosticAt('Adoption/ForeignGenerator', DiagnosticSeverity.fatal)],
  };
}

describe('AdoptionReportService', () => {
  it('writes byte-identical reports on two runs', () => {
    const first = service.build(fullRequest());
    const second = service.build(fullRequest());
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(service.renderMarkdown(first)).toBe(service.renderMarkdown(second));
    expect(service.renderMarkdown(first)).not.toContain('\r');
    expect(service.renderMarkdown(first).endsWith('\n')).toBe(true);
  });

  it('lists every H-row once', () => {
    const report = service.build(fullRequest());
    const ids = Array.from({ length: 12 }, (_, index) => `H${String(index + 1)}`);
    expect(report.hostedServices.map(({ id }) => id)).toEqual(ids);
    const markdown = service.renderMarkdown(report);
    for (const id of ids) {
      expect(markdown.split(`| ${id} |`)).toHaveLength(2);
    }
  });

  it('marks each H-row done by adopt, verified or manual', () => {
    const marks = service.build(fullRequest()).hostedServices.map(({ status }) => status);
    expect(marks.every((mark) => Object.values(HostedServiceStatus).includes(mark))).toBe(true);
    expect(marks[11]).toBe(HostedServiceStatus.doneByAdopt);
    expect(marks[4]).toBe(HostedServiceStatus.manual);
    const verified = service.build({ ...fullRequest(), verifiedHostedServiceIds: ['H5'] });
    expect(verified.hostedServices[4]?.status).toBe(HostedServiceStatus.verified);
  });

  it('counts each hunk in its own file class and lists the public items', () => {
    const { drift } = service.build(fullRequest());
    expect(drift?.classes).toEqual([
      { driftClass: DriftClass.publicSurface, fileCount: 1, hunkCount: 2 },
      { driftClass: DriftClass.scaffolding, fileCount: 1, hunkCount: 1 },
      { driftClass: DriftClass.cosmetic, fileCount: 1, hunkCount: 1 },
      { driftClass: DriftClass.internal, fileCount: 0, hunkCount: 0 },
    ]);
    expect(drift?.publicItems).toEqual([
      'Client.old was removed',
      'tests/a.test.ts (compiledTests): fails on the new SDK',
    ]);
  });

  it('counts a hunk on an unclassified path as public', () => {
    const request = { ...fullRequest(), driftHunks: [hunkOf('src/unknown.ts', '9')] };
    const counts = service.build(request).drift?.classes;
    expect(counts?.[0]).toEqual({
      driftClass: DriftClass.publicSurface,
      fileCount: 2,
      hunkCount: 1,
    });
  });

  it('reports the preconditions from what each step found', () => {
    const request = fullRequest();
    const failing = {
      ...request,
      diagnostics: [diagnosticAt('Adoption/StainlessBotActive', DiagnosticSeverity.error)],
    };
    const rows = service.build(failing).preconditions;
    expect(rows.map(({ outcome }) => outcome)).toEqual([
      AdoptionCheckOutcome.failed,
      AdoptionCheckOutcome.passed,
      AdoptionCheckOutcome.passed,
      AdoptionCheckOutcome.passed,
    ]);
    expect(service.build(refusedRequest()).preconditions.map(({ outcome }) => outcome)).toEqual(
      Array.from({ length: 4 }, () => AdoptionCheckOutcome.notRun),
    );
  });

  it('writes a refused run with every later section marked not run', () => {
    const report = service.build(refusedRequest());
    expect(report.layout).toBeNull();
    expect(report.drift).toBeNull();
    expect(report.result).toEqual({ errorCount: 1, warningCount: 0, isFailing: true });
    expect(service.renderMarkdown(report)).toContain('Result: FAILED (1 error, 0 warnings)');
  });

  it('flags the stale release PR and keeps the forge order', () => {
    const pullRequests = service.build(fullRequest()).releaseState?.openPullRequests;
    expect(pullRequests).toEqual([
      { id: '7', title: 'release: 1.4.1', isStale: true },
      { id: '9', title: 'release: 1.4.2', isStale: false },
    ]);
  });

  it('names no hosted identifier anywhere in the report', () => {
    const markdown = service.renderMarkdown(service.build(fullRequest())).toLowerCase();
    for (const identifier of hostedStainlessIdentifiers) {
      expect(markdown).not.toContain(identifier);
    }
  });
});
