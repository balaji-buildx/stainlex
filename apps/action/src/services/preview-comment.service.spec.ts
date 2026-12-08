import { DiagnosticsDeltaService, DiffReportService, type IDiffOutcome } from '@stainlex/core';
import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { CommitMessageService } from '@stainlex/release';
import { describe, expect, it } from 'vitest';

import { PreviewCommentService } from './preview-comment.service.js';

/**
 * M6 task 587's diagnostics delta: a finding is matched across the two builds by its code,
 * severity, target and place, never by its line or column.
 */

const { diagnosticJsonService } = createDiagnosticsModule();
const service = new PreviewCommentService(
  new DiagnosticsDeltaService(diagnosticJsonService),
  new DiffReportService(diagnosticJsonService),
  new CommitMessageService(),
);

/**
 * A spec Warning at one place in `openapi.yml`.
 *
 * @param jsonPointer - where in the spec.
 * @param line - the line it was found on.
 */
function specWarning(jsonPointer: string, line: number): IDiagnostic {
  return {
    code: 'Schema/MissingDescription',
    severity: DiagnosticSeverity.warning,
    message: `The schema at line ${String(line)} has no description.`,
    location: {
      spec: { file: 'openapi.yml', line, column: 7, jsonPointer },
      config: null,
      surface: null,
    },
    target: null,
    fix: null,
  };
}

/**
 * A diff outcome with these two builds' own findings.
 *
 * @param base - the base build's findings.
 * @param head - the head build's findings.
 */
function toOutcome(base: readonly IDiagnostic[], head: readonly IDiagnostic[]): IDiffOutcome {
  return {
    base: 'main',
    head: null,
    targets: [],
    modelDiff: { addedMethods: [], removedMethods: [], changedMethods: [], changedDefaults: [] },
    baselines: [],
    diagnostics: [],
    acknowledged: [],
    isFailing: false,
    baseBuildDiagnostics: base,
    headBuildDiagnostics: head,
  };
}

describe('PreviewCommentService: the diagnostics delta', () => {
  it('neither introduces nor fixes a pre-existing Warning that only moved lines', () => {
    const before = specWarning('/components/schemas/Account', 40);
    const moved = specWarning('/components/schemas/Account', 52);

    const comment = service.compose({
      outcome: toOutcome([before], [moved]),
      headRef: 'add-endpoint',
      commitMessage: null,
      targets: [],
    });

    expect(comment.diagnostics).toEqual({ introduced: [], fixed: [] });
  });

  it('introduces a Warning at a new place and fixes one that is gone', () => {
    const kept = specWarning('/components/schemas/Account', 40);
    const gone = specWarning('/components/schemas/Legacy', 90);
    const added = specWarning('/components/schemas/Note', 12);

    const comment = service.compose({
      outcome: toOutcome([kept, gone], [added, kept]),
      headRef: 'add-endpoint',
      commitMessage: null,
      targets: [],
    });

    expect(
      comment.diagnostics.introduced.map(({ location }) => location.spec?.jsonPointer),
    ).toEqual(['/components/schemas/Note']);
    expect(comment.diagnostics.fixed.map(({ location }) => location.spec?.jsonPointer)).toEqual([
      '/components/schemas/Legacy',
    ]);
  });

  it('tells a changed severity apart: a Note that became a Warning is introduced', () => {
    const note = { ...specWarning('/paths/~1accounts', 10), severity: DiagnosticSeverity.note };
    const warning = specWarning('/paths/~1accounts', 10);

    const comment = service.compose({
      outcome: toOutcome([note], [warning]),
      headRef: 'add-endpoint',
      commitMessage: null,
      targets: [],
    });

    expect(comment.diagnostics.introduced.map(({ severity }) => severity)).toEqual(['warning']);
    expect(comment.diagnostics.fixed.map(({ severity }) => severity)).toEqual(['note']);
  });
});
