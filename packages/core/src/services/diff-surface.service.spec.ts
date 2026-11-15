import { createDiagnosticsModule, FailOnThreshold } from '@stainlex/diagnostics';
import { GitRepositoryService } from '@stainlex/repo';
import type { ISdkModel } from '@stainlex/sdk-model';
import {
  BaselineCompileCheckService,
  BreakingClassifierService,
  type IBaselineCheckRequest,
  type IBaselineCompileOutcome,
  type IBaselineCompileRequest,
  type IBreakingClassification,
  type IPublicSurface,
  type ISurfaceReader,
  SurfaceDiffService,
} from '@stainlex/surface';
import type { IToolchain } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { childProcessKillGraceMs } from '../constants/child-process-kill-grace.constant.js';
import type { IDiffBaseline } from '../interfaces/i-diff-baseline.js';
import type { IDiffRequest } from '../interfaces/i-diff-request.js';
import type { IDiffSide } from '../interfaces/i-diff-side.js';
import { buildAcmeSdkModel } from './acme-model.spec-support.js';
import { ChildProcessService } from './child-process.service.js';
import { DiffSurfaceService } from './diff-surface.service.js';
import { EnvService } from './env.service.js';

/** A reader that reads every SDK as an empty surface: only the baseline routing is under test. */
class EmptySurfaceReader implements ISurfaceReader {
  readonly baselineTests = { directories: ['tests'], filePattern: /\.test\.ts$/ };

  constructor(readonly target: string) {}

  read(): Promise<IPublicSurface> {
    return Promise.resolve({ target: this.target, symbols: [] });
  }

  parseCheckFailures(): [] {
    return [];
  }
}

/** A classifier that finds no change. */
class NoChangeClassifier extends BreakingClassifierService {
  constructor() {
    super(new SurfaceDiffService(), []);
  }

  override classify(): IBreakingClassification {
    return { changes: [], isBreaking: false };
  }
}

/** Where one target's baseline was read from: a repository, or the base build's directory. */
interface IBaselineSource {
  target: string;
  source: string;
}

/** Records each baseline check's source instead of compiling anything. */
class RecordingBaselineCheck extends BaselineCompileCheckService {
  readonly sources: IBaselineSource[] = [];

  override check(request: IBaselineCompileRequest): Promise<IBaselineCompileOutcome> {
    this.sources.push({ target: request.target, source: `repository ${request.repositoryPath}` });
    return Promise.resolve({
      baselineRevision: `tip of ${request.repositoryPath}`,
      checkedFiles: [],
      failures: [],
    });
  }

  override checkDirectory(
    request: IBaselineCheckRequest,
    baselineDirectory: string,
  ): Promise<IBaselineCompileOutcome> {
    this.sources.push({
      target: request.target,
      source: `directory ${baselineDirectory.replaceAll('\\', '/')}`,
    });
    return Promise.resolve({ baselineRevision: null, checkedFiles: [], failures: [] });
  }
}

/** Each baseline check's source, and the baselines the diff reports. */
interface IBaselineRouting {
  sources: readonly IBaselineSource[];
  baselines: readonly IDiffBaseline[];
}

const targets = ['go', 'python', 'typescript'];
const toolchain: IToolchain = { resolve: () => 'unused' };
const runner = new ChildProcessService(new EnvService(), childProcessKillGraceMs);

describe('DiffSurfaceService: whose baseline each target is checked against (M6 task 587)', () => {
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildAcmeSdkModel();
  });

  /**
   * Compares three targets under `--breaking` with the given SDK repositories.
   *
   * @returns each target's recorded baseline source and the baselines the diff reports.
   */
  async function compare(
    repositories: Pick<IDiffRequest, 'sdkRepository' | 'sdkRepositoryByTarget'>,
  ): Promise<IBaselineRouting> {
    const baselineCheck = new RecordingBaselineCheck(
      new GitRepositoryService(runner, 'git'),
      runner,
      toolchain,
      { timeoutMs: 1000, outputLimitChars: 100 },
    );
    const service = new DiffSurfaceService({
      readers: targets.map((target) => new EmptySurfaceReader(target)),
      breakingClassifierService: new NoChangeClassifier(),
      baselineCompileCheckService: baselineCheck,
      checkCommandsByTarget: new Map(),
      createConfigBuilder: (): null => null,
      releaseBranch: 'main',
    });
    const side = (outputRoot: string): IDiffSide => ({
      outputRoot,
      model,
      writtenTargets: targets,
      suppressionRules: [],
      pathScope: { rootDirectory: '/workspace', knownPaths: [] },
      diagnostics: [],
    });
    const outcome = await service.compare({
      request: {
        startDirectory: '/workspace',
        configOverride: null,
        specOverrides: [],
        isVerbose: false,
        allowRemoteRefs: false,
        failOn: FailOnThreshold.error,
        base: 'main',
        head: null,
        isBreaking: true,
        ...repositories,
      },
      base: side('/scratch/base-output'),
      head: side('/scratch/head-output'),
      collector: createDiagnosticsModule().createCollector(),
    });
    return { sources: baselineCheck.sources, baselines: outcome.baselines };
  }

  it('checks each target against its own repository, and a target with none against its own base build', async () => {
    const { sources, baselines } = await compare({
      sdkRepository: null,
      sdkRepositoryByTarget: new Map([
        ['typescript', '/repos/acme-node'],
        ['python', '/repos/acme-python'],
      ]),
    });

    expect(sources).toEqual([
      { target: 'go', source: 'directory /scratch/base-output/go' },
      { target: 'python', source: 'repository /repos/acme-python' },
      { target: 'typescript', source: 'repository /repos/acme-node' },
    ]);
    expect(baselines.map(({ target, baselineRevision }) => [target, baselineRevision])).toEqual([
      ['go', null],
      ['python', 'tip of /repos/acme-python'],
      ['typescript', 'tip of /repos/acme-node'],
    ]);
  });

  it('never falls back from the map to the one --sdk-repo repository', async () => {
    const { sources } = await compare({
      sdkRepository: '/repos/acme-node',
      sdkRepositoryByTarget: new Map([['typescript', '/repos/acme-node']]),
    });

    expect(sources.map(({ source }) => source)).toEqual([
      'directory /scratch/base-output/go',
      'directory /scratch/base-output/python',
      'repository /repos/acme-node',
    ]);
  });

  it('without a map, checks every target against --sdk-repo, as stainlex diff does', async () => {
    const { sources } = await compare({ sdkRepository: '/repos/acme-node' });

    expect(sources.map(({ source }) => source)).toEqual([
      'repository /repos/acme-node',
      'repository /repos/acme-node',
      'repository /repos/acme-node',
    ]);
  });
});
