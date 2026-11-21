import {
  createDiagnosticsModule,
  DiagnosticSeverity,
  FailOnThreshold,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IDiffOutcome } from '../interfaces/i-diff-outcome.js';
import type { IDiffRequest } from '../interfaces/i-diff-request.js';
import type { IPreviewRequest } from '../interfaces/i-preview-request.js';
import { DiagnosticsDeltaService } from './diagnostics-delta.service.js';
import { PreviewService } from './preview.service.js';

const { diagnosticJsonService, failOnPolicyService } = createDiagnosticsModule();

/** A Warning at one place in the spec. */
const warning: IDiagnostic = {
  code: 'Schema/MissingDescription',
  severity: DiagnosticSeverity.warning,
  message: 'The schema has no description.',
  location: {
    spec: { file: 'openapi.yml', line: 3, column: 5, jsonPointer: '/components/schemas/A' },
    config: null,
    surface: null,
  },
  target: null,
  fix: null,
};

/**
 * A diff outcome.
 *
 * @param base - the revision the diff compared.
 * @param headBuildDiagnostics - the head build's findings; the base build has none.
 * @param isFailing - the diff's own verdict.
 */
function toDiffOutcome(
  base: string,
  headBuildDiagnostics: readonly IDiagnostic[],
  isFailing: boolean,
): IDiffOutcome {
  return {
    base,
    head: null,
    targets: [],
    modelDiff: { addedMethods: [], removedMethods: [], changedMethods: [], changedDefaults: [] },
    baselines: [],
    diagnostics: [],
    acknowledged: [],
    isFailing,
    baseBuildDiagnostics: [],
    headBuildDiagnostics,
  };
}

/** What a spec sets up: the head build's findings, the diff's verdict and the base resolution finds. */
interface IScenario {
  headBuildDiagnostics: readonly IDiagnostic[];
  isDiffFailing: boolean;
  mergeBase: string;
}

/**
 * A preview service over a fake diff and a fake git, recording the diff requests.
 *
 * @param scenario - what the fakes find.
 */
function createService(scenario: IScenario): {
  service: PreviewService;
  diffRequests: IDiffRequest[];
} {
  const diffRequests: IDiffRequest[] = [];
  const service = new PreviewService({
    diff: (request: IDiffRequest): Promise<IDiffOutcome> => {
      diffRequests.push(request);
      return Promise.resolve(
        toDiffOutcome(request.base, scenario.headBuildDiagnostics, scenario.isDiffFailing),
      );
    },
    resolveBase: (): Promise<string> => Promise.resolve(scenario.mergeBase),
    diagnosticsDeltaService: new DiagnosticsDeltaService(diagnosticJsonService),
    failOnPolicyService,
  });
  return { service, diffRequests };
}

/**
 * A preview request.
 *
 * @param base - `--base`, or `null`.
 * @param failOn - `--fail-on`.
 */
function toRequest(base: string | null, failOn: FailOnThreshold): IPreviewRequest {
  const build: IBuildRequest = {
    startDirectory: '/work',
    configOverride: null,
    specOverrides: [],
    isVerbose: false,
    allowRemoteRefs: false,
    failOn,
    isTestStepSkipped: false,
    isIntegrating: false,
    isPushing: false,
    isResuming: false,
  };
  return { ...build, base };
}

describe('PreviewService', () => {
  it('runs diff --breaking of the named base against the working tree', async () => {
    const { service, diffRequests } = createService({
      headBuildDiagnostics: [],
      isDiffFailing: false,
      mergeBase: 'unused',
    });

    const outcome = await service.preview(toRequest('v1', FailOnThreshold.error));

    expect(diffRequests).toMatchObject([{ base: 'v1', head: null, isBreaking: true }]);
    expect(outcome.diff.base).toBe('v1');
  });

  it('defaults the base to what the base resolution finds', async () => {
    const { service, diffRequests } = createService({
      headBuildDiagnostics: [],
      isDiffFailing: false,
      mergeBase: 'abc1234',
    });

    await service.preview(toRequest(null, FailOnThreshold.error));

    expect(diffRequests[0]?.base).toBe('abc1234');
  });

  it('--fail-on warning fails the run on an introduced Warning, and --fail-on never does not (F40 acceptance 3)', async () => {
    const scenario: IScenario = {
      headBuildDiagnostics: [warning],
      isDiffFailing: false,
      mergeBase: 'abc1234',
    };

    const strict = await createService(scenario).service.preview(
      toRequest(null, FailOnThreshold.warning),
    );
    const lenient = await createService(scenario).service.preview(
      toRequest(null, FailOnThreshold.never),
    );
    const defaulted = await createService(scenario).service.preview(
      toRequest(null, FailOnThreshold.error),
    );

    expect(strict.delta.introduced).toHaveLength(1);
    expect(strict.isFailing).toBe(true);
    expect(lenient.isFailing).toBe(false);
    expect(defaulted.isFailing).toBe(false);
  });

  it('fails when the diff itself fails', async () => {
    const { service } = createService({
      headBuildDiagnostics: [],
      isDiffFailing: true,
      mergeBase: 'abc1234',
    });

    expect((await service.preview(toRequest('v1', FailOnThreshold.error))).isFailing).toBe(true);
  });
});
