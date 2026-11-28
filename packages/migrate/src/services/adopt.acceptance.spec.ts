import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import { GithubGitHost, hostedStainlessBotName, ReviewRequestState } from '@stainlex/repo';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { listForcedPushArguments } from '../../../../test/support/forced-push-arguments.mjs';
import type { IScriptedGithubApi } from '../../../../test/support/interfaces/i-scripted-github-api.js';
import type { IStainlessRepoOptions } from '../../../../test/support/interfaces/i-stainless-repo-options.js';
import type { IStainlessRepository } from '../../../../test/support/interfaces/i-stainless-repository.js';
import { startScriptedGithubApi } from '../../../../test/support/scripted-github-api.mjs';
import { goSdkClient } from '../../../../test/support/stainless-sdk-files.mjs';
import { workflowsDirectory } from '../constants/adoption-layout.constant.js';
import { DriftClass } from '../enums/drift-class.enum.js';
import { HostedServiceStatus } from '../enums/hosted-service-status.enum.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import type { IAdoptionIntegration } from '../interfaces/i-adoption-integration.js';
import {
  createAcceptanceServices,
  FixedClock,
  type IAcceptanceServices,
} from './adopt-acceptance-services.spec-support.js';
import {
  acceptanceSpecText,
  buildAdoptableRepository,
  classifyAndIntegrate,
  finishAdoption,
  git,
  type IAcceptanceScenario,
  type IAdoptionSteps,
  listAdoptionCodes,
  listOpenReleasePullRequests,
  measureCandidate,
  requireLayout,
  runAdoption,
  startAdoption,
} from './adopt-acceptance.spec-support.js';
import { gitExecutable } from './git-process-runner.spec-support.js';
import { parityTestTimeoutMs } from './parity-runner.spec-support.js';

const scratchDirectory = mkdtempSync(join(tmpdir(), 'stainlex-adopt-acceptance-'));
const specPath = join(scratchDirectory, 'openapi.yml');
writeFileSync(specPath, acceptanceSpecText);
const checkerPath = fileURLToPath(
  new URL('../../../../tools/check-no-hosted-stainless.mjs', import.meta.url),
);

/** The scripted GitHub API's one creation time, plus a number of days: the fixed "now" of a run. */
function daysAfterFakeCreation(days: number): Date {
  return new Date(Date.UTC(1970, 0, 1 + days));
}

/** A release PR's head branch, as the layout lists release branches (release workflow observed §3). */
const releaseBranch = 'release-please--branches--main--changes--next';

/** T1's internal change: the content type in one unexported constant, the wire unchanged. */
const internalClient = goSdkClient
  .replace(')\n\n// Client', ')\n\nconst contentType = "application/json"\n\n// Client')
  .replace('"Content-Type", "application/json"', '"Content-Type", contentType');

/**
 * T1's wire change behind the same surface: `Create` sends `[]` where G0 sends `{}`, the same length,
 * so only the body differs and parity check 3 reports exactly one difference.
 */
const wireChangedClient = goSdkClient.replace(
  'c.send("POST", "/v1/records", "{}")',
  'c.send("POST", "/v1/records", "[]")',
);

let api: IScriptedGithubApi;
let host: GithubGitHost;

/** Builds the forge on the scripted GitHub API; each PR head follows the remote's branch tip. */
async function startForge(): Promise<void> {
  api = await startScriptedGithubApi();
  host = new GithubGitHost({
    owner: 'o',
    repository: 'r',
    tokenInput: 'token',
    environmentToken: undefined,
    apiBaseUrl: api.origin,
    uploadBaseUrl: api.origin,
  });
}

/**
 * Reads where the bare remote has a branch, as GitHub serves a pull request's head.
 *
 * @param remotePath - the bare remote.
 * @returns a resolver from branch name to tip, the all-zero id for a missing branch.
 */
function followRemote(remotePath: string): (branch: string) => string {
  return (branch) => {
    const child = spawnSync(
      gitExecutable,
      ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`],
      {
        cwd: remotePath,
        env: {},
        encoding: 'utf8',
      },
    );
    return child.status === 0 ? child.stdout.trim() : '0'.repeat(40);
  };
}

/** One adoption run, with the services it ran on and the repository it adopted. */
interface IAdoptedRun extends IAdoptionSteps {
  services: IAcceptanceServices;
  repository: IStainlessRepository;
}

/** One scripted repository and the scenario that adopts it. */
interface IPreparedAdoption {
  repository: IStainlessRepository;
  scenario: IAcceptanceScenario;
}

/**
 * Builds a scripted repository and its scenario: pinned inputs, a freeze after every commit, and a
 * T1 equal to G0 unless given.
 *
 * @param services - the services, whose git service measures the candidate.
 * @param name - the repository's directory name.
 * @param overrides - the builder options to vary.
 * @param scenario - the scenario fields to vary.
 * @returns the repository and the scenario.
 */
function prepareAdoption(
  services: IAcceptanceServices,
  name: string,
  overrides: Partial<IStainlessRepoOptions> = {},
  scenario: Partial<IAcceptanceScenario> = {},
): IPreparedAdoption {
  const repository = buildAdoptableRepository(scratchDirectory, name, overrides);
  return {
    repository,
    scenario: {
      sourcePath: repository.workingPath,
      startDirectory: join(scratchDirectory, `${name}-start`),
      frozenAt: new Date(Date.now() + 3_600_000),
      candidate: measureCandidate(services),
      regeneratedFiles: {},
      specPath,
      ...scenario,
    },
  };
}

/**
 * Runs one adoption on a scripted repository, at a clock 59 days after the fake's PR time.
 *
 * @param name - the repository's directory name.
 * @param overrides - the builder options to vary.
 * @param scenario - the scenario fields to vary.
 * @returns the steps and the services.
 */
async function adopt(
  name: string,
  overrides: Partial<IStainlessRepoOptions> = {},
  scenario: Partial<IAcceptanceScenario> = {},
): Promise<IAdoptedRun> {
  const services = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(59)));
  const prepared = prepareAdoption(services, name, overrides, scenario);
  const steps = await runAdoption(services, prepared.scenario, host);
  return { ...steps, services, repository: prepared.repository };
}

/**
 * Lists every ref of a repository with its commit.
 *
 * @param repositoryPath - the repository, bare or not.
 * @returns one `<ref> <commit>` line per ref.
 */
function listRefs(repositoryPath: string): string {
  return git(repositoryPath, 'for-each-ref', '--format=%(refname) %(objectname)');
}

/**
 * Lists every ref of a working clone with its commit, and its status.
 *
 * @param repositoryPath - the repository.
 * @returns the refs and the porcelain status.
 */
function snapshotRepository(repositoryPath: string): string {
  return [
    git(repositoryPath, 'for-each-ref', '--format=%(refname) %(objectname)'),
    git(repositoryPath, 'status', '--porcelain'),
  ].join('\n');
}

/**
 * Pushes an adoption as `--push` does, with no finding left.
 *
 * @param adopted - the run.
 * @returns the push.
 */
async function pushAdoption(
  adopted: IAdoptedRun,
): ReturnType<IAcceptanceServices['adoptionPushService']['push']> {
  api.trackBranchTips(followRemote(adopted.repository.mirrorPath));
  return adopted.services.adoptionPushService.push({
    workspace: adopted.workspace,
    integratedBranch: 'next',
    integration: requireIntegration(adopted.integration),
    diagnostics: adopted.collector.list(),
  });
}

/** Narrows step 5's result to an integration that applied. */
function requireIntegration(integration: IAdoptionIntegration | null): IAdoptionIntegration {
  if (integration === null) {
    throw new Error('step 5 did not run');
  }
  return integration;
}

/** The release-managed paths left out of acceptance 2's comparison (repo adoption §4). */
const outsideReleaseManagedPaths = [
  '--',
  '.',
  ':(exclude)CHANGELOG.md',
  ':(exclude).release-please-manifest.json',
];

beforeEach(startForge);

afterEach(async () => {
  await api.stop();
});

afterAll(() => {
  rmSync(scratchDirectory, { recursive: true, force: true });
});

describe('adopt on a scripted Go repository', () => {
  it(
    'f46-acceptance-2',
    async () => {
      const adopted = await adopt(
        'acceptance-2',
        {},
        { regeneratedFiles: { 'client.go': internalClient } },
      );
      const clonePath = adopted.workspace.clonePath;
      const integration = requireIntegration(adopted.integration);
      const { baseGenerated: g0, baseIntegrated: n0 } = integration;
      const before = git(clonePath, 'diff', g0, n0, ...outsideReleaseManagedPaths);

      const after = git(clonePath, 'diff', 'generated', 'next', ...outsideReleaseManagedPaths);

      expect(listAdoptionCodes(adopted.collector.list())).toEqual([]);
      // The real parity check ran: T1 changes client.go internally, and all three checks agreed.
      expect(adopted.drift?.paths).toContainEqual({
        path: 'client.go',
        driftClass: DriftClass.internal,
      });
      expect(adopted.drift?.parityDifferences).toEqual([]);
      expect(git(clonePath, 'rev-parse', 'generated')).toBe(integration.adoptedGenerated);
      expect(git(clonePath, 'rev-parse', 'next')).toBe(integration.adoptedIntegrated);
      expect(after).toBe(before);
      expect(before).toContain('+Install it from the module proxy.');
      expect(before).toContain('+++ b/custom/notes.ts');
      expect(before).toContain('+++ b/.github/workflows/publish-release.yml');
      expect(adopted.invariant?.isHeld).toBe(true);
    },
    parityTestTimeoutMs,
  );

  it(
    'f46-acceptance-4',
    async () => {
      const adopted = await adopt('acceptance-4');
      const { services } = adopted;
      const releaseClone = join(scratchDirectory, 'acceptance-4-release');
      git(
        scratchDirectory,
        'clone',
        '--quiet',
        '--branch',
        'next',
        adopted.workspace.clonePath,
        releaseClone,
      );
      writeFileSync(join(releaseClone, 'custom', 'notes.ts'), 'export const note = 2;\n');
      git(releaseClone, 'commit', '--quiet', '-am', 'fix: correct the note');
      const collector = new DiagnosticCollector(diagnosticCatalogue);
      const manifestText = git(releaseClone, 'show', 'next:.release-please-manifest.json');
      const configText = git(releaseClone, 'show', 'next:release-please-config.json');

      const plan = await services.releasePullRequestService.planPullRequest(
        {
          config: services.releaseConfigService.read(
            configText,
            'release-please-config.json',
            collector,
          ),
          manifest: services.releaseManifestService.read(
            manifestText,
            '.release-please-manifest.json',
          ),
          sourceCommit: git(releaseClone, 'rev-parse', 'next'),
          commits: await services.conventionalCommitService.listCommitsSince(
            releaseClone,
            'next',
            'v1.4.0',
          ),
          breaks: [],
          releaseBranch: 'main',
          remoteBranches: [],
          reviewers: [],
          repositoryUrl: 'https://example.invalid/o/r',
          changelog: null,
          extraFiles: [],
        },
        collector,
      );

      expect(adopted.run.regeneration?.manifestVersion).toBe('1.4.0');
      expect(adopted.releaseState?.version).toBe('1.4.0');
      expect(plan?.version).toBe('1.4.1');
      expect(plan?.draft.title).toBe('release: 1.4.1');
      expect(plan?.draft.body).toContain('correct the note');
      // The observed sections show `chore`, so the adoption commit is listed too, under Chores.
      expect(plan?.draft.body).toContain('adopt stainlex generator');
      expect(collector.list()).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'f46-acceptance-5',
    async () => {
      const adopted = await adopt('acceptance-5');
      const clonePath = adopted.workspace.clonePath;
      const n1 = requireIntegration(adopted.integration).adoptedIntegrated ?? '';
      const treePath = join(scratchDirectory, 'acceptance-5-tree');
      await adopted.services.gitRepositoryService.archiveRevision(clonePath, n1, treePath);

      const check = spawnSync(
        process.execPath,
        [checkerPath, '--sdk-output', '--root', join(treePath, '.github')],
        { encoding: 'utf8' },
      );

      expect(readdirSync(join(treePath, workflowsDirectory)).sort()).toEqual([
        'ci.yml',
        'publish-release.yml',
      ]);
      expect(check.status).toBe(0);
      expect(listAdoptionCodes(adopted.collector.list())).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'writes the report from the run, with H5 verified from the adopted tree, and pushes once to the fake',
    async () => {
      const services = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(59)));
      const { repository, scenario } = prepareAdoption(services, 'report-and-push');
      // P5: the user's clone is read, never written, from the first step to the push.
      const sourceBefore = snapshotRepository(repository.workingPath);
      const adopted: IAdoptedRun = {
        ...(await runAdoption(services, scenario, host)),
        services,
        repository,
      };
      const { workspace } = adopted;
      const integration = requireIntegration(adopted.integration);
      const workflowNamesAfter = await services.gitRepositoryService.history.listDirectoryEntries(
        workspace.clonePath,
        requireLayout(adopted.run).integratedRef,
        workflowsDirectory,
      );
      const report = services.adoptionReportService.build({
        run: adopted.run,
        drift: adopted.drift,
        driftHunks: await services.gitRepositoryService.fingerprintHunks(
          workspace.clonePath,
          integration.baseGenerated,
          integration.adoptedGenerated,
          [],
        ),
        invariant: adopted.invariant,
        releaseState: adopted.releaseState,
        openReleasePullRequests: adopted.openReleasePullRequests,
        workflowNamesAfter,
        diagnostics: adopted.collector.list(),
      });

      const pushed = await pushAdoption(adopted);

      expect(report.hostedServices.find(({ id }) => id === 'H5')?.status).toBe(
        HostedServiceStatus.verified,
      );
      expect(report.drift?.hasPublicDrift).toBe(false);
      expect(report.invariant).not.toBeNull();
      expect(report.result.isFailing).toBe(false);
      expect(pushed.pushedBranches).toEqual(['generated', 'stainlex/adopt']);
      expect(pushed.reviewRequest).toMatchObject({ head: 'stainlex/adopt', base: 'next' });
      // The forge's head is N1, which is how the rollback recognises the adoption PR.
      expect((await host.findReviewRequest('stainlex/adopt', 'next'))?.headCommit).toBe(
        integration.adoptedIntegrated,
      );
      expect(api.listPulls('o', 'r')).toHaveLength(1);
      expect(api.listPulls('o', 'r')[0]).toMatchObject({
        state: 'open',
        head: { ref: 'stainlex/adopt' },
        base: { ref: 'next' },
      });
      expect(git(repository.mirrorPath, 'rev-parse', 'generated')).toBe(
        integration.adoptedGenerated,
      );
      expect(git(repository.mirrorPath, 'rev-parse', 'next')).toBe(integration.baseIntegrated);
      expect(services.gitRunner.calls.flatMap((call) => listForcedPushArguments(call))).toEqual([]);
      expect(snapshotRepository(repository.workingPath)).toBe(sourceBefore);
    },
    parityTestTimeoutMs,
  );
});

describe('the nine Adoption codes, each raised once at its severity', () => {
  it('raises Adoption/NotStainlessLayout once', async () => {
    const adopted = await adopt('not-stainless', { hasGeneratedBranch: false });

    expect(adopted.run.layout).toBeNull();
    expect(listAdoptionCodes(adopted.collector.list())).toEqual([
      ['Adoption/NotStainlessLayout', DiagnosticSeverity.fatal],
    ]);
  });

  // The castiron refusal, with no network read.
  it('raises Adoption/ForeignGenerator once', async () => {
    const fetchStub = vi.fn();
    vi.stubGlobal('fetch', fetchStub);
    try {
      const adopted = await adopt('castiron', { layout: 'castiron' });

      expect(adopted.run.layout).toBeNull();
      expect(adopted.run.regeneration).toBeNull();
      expect(listAdoptionCodes(adopted.collector.list())).toEqual([
        ['Adoption/ForeignGenerator', DiagnosticSeverity.fatal],
      ]);
      expect(fetchStub).toHaveBeenCalledTimes(0);
      expect(adopted.services.gitRunner.calls.flat().filter((arg) => arg.includes('://'))).toEqual(
        [],
      );
      expect(
        adopted.services.gitRunner.calls.map((args) => args.find((arg) => !arg.startsWith('-'))),
      ).not.toContain('ls-remote');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it(
    'raises Adoption/StainlessBotActive once',
    async () => {
      const adopted = await adopt(
        'bot-active',
        { botName: hostedStainlessBotName },
        { frozenAt: new Date(Date.UTC(2000, 0, 1)) },
      );

      expect(listAdoptionCodes(adopted.collector.list())).toEqual([
        ['Adoption/StainlessBotActive', DiagnosticSeverity.error],
      ]);
    },
    parityTestTimeoutMs,
  );

  it(
    'raises Adoption/GeneratedNotIntegrated once',
    async () => {
      const adopted = await adopt('not-integrated', { unintegratedCommitCount: 1 });

      expect(listAdoptionCodes(adopted.collector.list())).toEqual([
        ['Adoption/GeneratedNotIntegrated', DiagnosticSeverity.fatal],
      ]);
    },
    parityTestTimeoutMs,
  );

  it('raises Adoption/InputsUnpinned once', async () => {
    const adopted = await adopt('unpinned', {}, { candidate: null });

    expect(adopted.run.regeneration).toBeNull();
    expect(listAdoptionCodes(adopted.collector.list())).toEqual([
      ['Adoption/InputsUnpinned', DiagnosticSeverity.error],
    ]);
  });

  it('raises Adoption/InputHashMismatch once', async () => {
    const services = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(59)));
    const prepared = prepareAdoption(services, 'hash-mismatch');
    const candidate = measureCandidate(
      services,
      'organization:\n  name: records\ntargets:\n  go: {} \n',
    );

    const steps = await runAdoption(services, { ...prepared.scenario, candidate }, host);

    expect(steps.run.regeneration).toBeNull();
    expect(listAdoptionCodes(steps.collector.list())).toEqual([
      ['Adoption/InputHashMismatch', DiagnosticSeverity.error],
    ]);
  });

  it(
    // A wire change the real parity check finds, behind an unchanged surface.
    'raises Adoption/PublicSurfaceDrift once',
    async () => {
      const adopted = await adopt(
        'public-drift',
        {},
        { regeneratedFiles: { 'client.go': wireChangedClient } },
      );

      expect(listAdoptionCodes(adopted.collector.list())).toEqual([
        ['Adoption/PublicSurfaceDrift', DiagnosticSeverity.error],
      ]);
      expect(adopted.drift?.surfaceChanges).toEqual([]);
      expect(adopted.drift?.parityDifferences.map(({ check }) => check)).toEqual([
        ParityCheckKind.wire,
      ]);
      expect(adopted.drift?.hasPublicDrift).toBe(true);
      // Public drift blocks G1 (repo adoption §4 step 3): nothing was committed.
      expect(adopted.integration).toBeNull();
      expect(git(adopted.workspace.clonePath, 'rev-parse', 'generated')).toBe(
        adopted.repository.generatedTip,
      );
    },
    parityTestTimeoutMs,
  );

  it(
    // One custom line changed in N1.
    'raises Adoption/CustomCodeChanged once',
    async () => {
      const services = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(59)));
      const prepared = prepareAdoption(services, 'custom-changed');
      const start = await startAdoption(services, prepared.scenario);
      const { drift, integration } = await classifyAndIntegrate(services, start, specPath);
      const clonePath = start.workspace.clonePath;
      // The fault: N1 changes one line of the customer's README, as a broken merge would. It is
      // amended in a side worktree, so the clone's own working tree (T1) is left alone.
      const n1 = requireIntegration(integration).adoptedIntegrated ?? '';
      const sideTree = join(scratchDirectory, 'custom-changed-side');
      git(clonePath, 'worktree', 'add', '--quiet', '--detach', sideTree, n1);
      writeFileSync(join(sideTree, 'README.md'), '# SDK\n\nInstall it from somewhere else.\n');
      git(sideTree, 'commit', '--quiet', '--amend', '--no-edit', '-a');
      const injected = git(sideTree, 'rev-parse', 'HEAD');
      git(clonePath, 'update-ref', 'refs/heads/next', injected, n1);

      const steps = await finishAdoption(
        services,
        {
          ...start,
          drift,
          integration: { ...requireIntegration(integration), adoptedIntegrated: injected },
        },
        host,
      );

      expect(steps.invariant?.isHeld).toBe(false);
      expect(steps.invariant?.customCodeChangedPaths).toEqual(['README.md']);
      expect(listAdoptionCodes(steps.collector.list())).toEqual([
        ['Adoption/CustomCodeChanged', DiagnosticSeverity.fatal],
      ]);
    },
    parityTestTimeoutMs,
  );

  it(
    // A release PR 61 days old warns; at 59 days it does not.
    'raises Adoption/StaleReleasePr once',
    async () => {
      await host.openReviewRequest({
        head: releaseBranch,
        base: 'main',
        title: 'release: 1.4.1',
        body: '',
      });
      const services = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(61)));
      const prepared = prepareAdoption(services, 'stale-release', {
        extraBranches: [releaseBranch],
      });

      const steps = await runAdoption(services, prepared.scenario, host);

      expect(steps.openReleasePullRequests).toEqual([
        { id: '1', title: 'release: 1.4.1', openedAt: daysAfterFakeCreation(0) },
      ]);
      expect(steps.releaseState?.stalePullRequestIds).toEqual(['1']);
      expect(listAdoptionCodes(steps.collector.list())).toEqual([
        ['Adoption/StaleReleasePr', DiagnosticSeverity.warning],
      ]);
      const layout = requireLayout(steps.run);
      const fresh = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(59)));
      const freshCollector = new DiagnosticCollector(diagnosticCatalogue);
      const freshState = await fresh.migrateModule.adoptionReleaseStateService.read({
        repositoryPath: steps.workspace.clonePath,
        layout,
        openReleasePullRequests: await listOpenReleasePullRequests(host, layout),
        collector: freshCollector,
      });
      expect(freshState.stalePullRequestIds).toEqual([]);
      expect(listAdoptionCodes(freshCollector.list())).toEqual([]);
    },
    parityTestTimeoutMs,
  );
});

describe('the three rollback paths of appendix §C', () => {
  it('rolls back before --push by deleting the scratch clone, changing nothing else', async () => {
    const services = createAcceptanceServices(host, new FixedClock(daysAfterFakeCreation(59)));
    const { repository, scenario } = prepareAdoption(services, 'rollback-before-push');
    const sourceBefore = snapshotRepository(repository.workingPath);
    const remoteBefore = listRefs(repository.mirrorPath);
    const start = await startAdoption(services, scenario);

    await services.adoptionRollbackService.discardWorkspace(start.workspace);

    expect(existsSync(start.workspace.clonePath)).toBe(false);
    expect(snapshotRepository(repository.workingPath)).toBe(sourceBefore);
    expect(listRefs(repository.mirrorPath)).toBe(remoteBefore);
  });

  it(
    'rolls back after --push and before the merge: the PR closed, generated reverted by a fast-forward',
    async () => {
      const adopted = await adopt(
        'rollback-before-merge',
        {},
        { regeneratedFiles: { 'client.go': internalClient } },
      );
      const integration = requireIntegration(adopted.integration);
      await pushAdoption(adopted);
      const rollbackClone = join(scratchDirectory, 'rollback-before-merge-clone');
      git(scratchDirectory, 'clone', '--quiet', adopted.repository.mirrorPath, rollbackClone);

      const rollback = await adopted.services.adoptionRollbackService.revertPushed({
        repositoryPath: rollbackClone,
        remote: 'origin',
        integratedBranch: 'next',
        integration,
      });

      expectGeneratedRestored(adopted.repository.mirrorPath, integration);
      expect(rollback.closedRequest?.state).toBe(ReviewRequestState.closed);
      expect(rollback.revertRequest).toBeNull();
      expect(git(adopted.repository.mirrorPath, 'rev-parse', 'next')).toBe(
        integration.baseIntegrated,
      );
      expect(
        adopted.services.gitRunner.calls.flatMap((call) => listForcedPushArguments(call)),
      ).toEqual([]);
    },
    parityTestTimeoutMs,
  );

  it(
    'rolls back after the merge: generated reverted and a revert PR into next',
    async () => {
      const adopted = await adopt(
        'rollback-after-merge',
        {},
        { regeneratedFiles: { 'client.go': internalClient } },
      );
      const integration = requireIntegration(adopted.integration);
      await pushAdoption(adopted);
      const rollbackClone = join(scratchDirectory, 'rollback-after-merge-clone');
      git(scratchDirectory, 'clone', '--quiet', adopted.repository.mirrorPath, rollbackClone);
      git(
        rollbackClone,
        'push',
        '--quiet',
        'origin',
        `${integration.adoptedIntegrated ?? ''}:refs/heads/next`,
      );

      const rollback = await adopted.services.adoptionRollbackService.revertPushed({
        repositoryPath: rollbackClone,
        remote: 'origin',
        integratedBranch: 'next',
        integration,
      });

      expectGeneratedRestored(adopted.repository.mirrorPath, integration);
      expect(rollback.revertRequest).toMatchObject({ head: 'stainlex/revert-adopt', base: 'next' });
      expect(git(adopted.repository.mirrorPath, 'rev-parse', 'stainlex/revert-adopt^')).toBe(
        integration.adoptedIntegrated,
      );
      expect(
        adopted.services.gitRunner.calls.flatMap((call) => listForcedPushArguments(call)),
      ).toEqual([]);
    },
    parityTestTimeoutMs,
  );
});

/**
 * Asserts the remote's `generated` is one fast-forward past G1, holding G0's tree.
 *
 * @param remotePath - the bare remote.
 * @param integration - G0 and G1.
 */
function expectGeneratedRestored(remotePath: string, integration: IAdoptionIntegration): void {
  const tip = git(remotePath, 'rev-parse', 'generated');
  expect(git(remotePath, 'rev-list', '--parents', '-n', '1', tip)).toBe(
    `${tip} ${integration.adoptedGenerated}`,
  );
  expect(git(remotePath, 'rev-parse', `${tip}^{tree}`)).toBe(
    git(remotePath, 'rev-parse', `${integration.baseGenerated}^{tree}`),
  );
  expect(git(remotePath, 'log', '-1', '--format=%s', tip)).toBe(
    'chore(internal): revert stainlex adoption',
  );
}
