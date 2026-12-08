import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { CompatibilityVerdict, SurfaceChangeKind } from '@stainlex/surface';
import { Ajv } from 'ajv';
import { describe, expect, it } from 'vitest';

import { cliResultSchemaVersion } from '../constants/cli-result-schema-version.constant.js';
import type { IDiffOutcome } from '../interfaces/i-diff-outcome.js';
import { diffResultSchema } from '../schemas/diff-result.schema.js';
import { DiffReportService } from './diff-report.service.js';

/** A finding whose keys are deliberately out of F4's order, to prove the document reorders them. */
const surfaceBreak = {
  fix: null,
  target: 'typescript',
  location: { surface: { target: 'typescript', symbol: 'Acme.Account' }, config: null, spec: null },
  message: "The typescript SDK's Acme.Account was removed.",
  severity: DiagnosticSeverity.error,
  code: 'Breaking/SurfaceChanged',
} satisfies IDiagnostic;

const outcome: IDiffOutcome = {
  base: 'main',
  head: null,
  targets: [
    {
      target: 'typescript',
      changes: [
        {
          kind: SurfaceChangeKind.removed,
          path: 'Acme.Account',
          renamedFrom: null,
          verdict: CompatibilityVerdict.breaking,
        },
      ],
    },
  ],
  modelDiff: { addedMethods: [], removedMethods: [], changedMethods: [], changedDefaults: [] },
  baselines: [],
  diagnostics: [surfaceBreak],
  acknowledged: [],
  isFailing: true,
  baseBuildDiagnostics: [],
  headBuildDiagnostics: [],
};

const service = new DiffReportService(createDiagnosticsModule().diagnosticJsonService);

describe('DiffReportService', () => {
  it('writes every key in the fixed order, with the result schema version and the verdict', () => {
    const report = service.toJsonReport(outcome);

    expect(Object.keys(report)).toEqual([
      'schemaVersion',
      'isFailing',
      'base',
      'head',
      'targets',
      'modelDiff',
      'baselines',
      'diagnostics',
      'acknowledged',
    ]);
    expect(report.schemaVersion).toBe(cliResultSchemaVersion);
    expect(report.isFailing).toBe(true);
    expect(Object.keys(report.diagnostics[0] ?? {})).toEqual([
      'code',
      'severity',
      'message',
      'location',
      'target',
      'fix',
    ]);
  });

  it('leaves the side builds out, so the document validates against the closed schema', () => {
    const validate = new Ajv({ strict: false }).compile(diffResultSchema);

    expect(validate(service.toJsonReport(outcome)), JSON.stringify(validate.errors)).toBe(true);
  });

  it('renders two-space-indented JSON ending in one line feed', () => {
    const text = service.renderJson(outcome);

    expect(text).toBe(`${JSON.stringify(service.toJsonReport(outcome), null, 2)}\n`);
    expect(text.endsWith('}\n')).toBe(true);
  });
});
