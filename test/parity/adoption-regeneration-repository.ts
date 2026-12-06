import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  createStainlexCore,
  EnvService,
  type IStainlexCore,
} from '@stainlex/core';
import { FailOnThreshold } from '@stainlex/diagnostics';
import { Ajv } from 'ajv';
import { isMap, parseDocument } from 'yaml';

import {
  apiUrlVariable,
  repositoryVariable,
  tokenVariable,
} from '../../apps/action/src/constants/sync-mode.constant.js';
import { createBuildModeRunner } from '../../apps/action/src/action.module.js';
import type { IActionInputs } from '../../apps/action/src/interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../../apps/action/src/interfaces/i-action-mode-outcome.js';
import { ActionInputService } from '../../apps/action/src/services/action-input.service.js';
import type { IAdoptJsonReport } from '../../apps/cli/src/interfaces/i-adopt-json-report.js';
import { adoptResultSchema } from '../../apps/cli/src/schemas/adopt-result.schema.js';
import { CliProgramService } from '../../apps/cli/src/services/cli-program.service.js';
import {
  CapturingReporter,
  FakeHostProcess,
} from '../../apps/cli/src/services/cli-program.spec-support.js';
import { ExitCodeService } from '../../apps/cli/src/services/exit-code.service.js';
import type { IScriptedGithubApi } from '../support/interfaces/i-scripted-github-api.js';
import { layCustomCode, readCustomCode } from './adoption-custom-code.js';
import { readOverlayAnchors } from './adoption-spec-patches.js';
import { AdoptionBaseline } from './enums/adoption-baseline.enum.js';
import type { IAdoptionCliRun } from './interfaces/i-adoption-cli-run.js';
import type { IAdoptionInputs } from './interfaces/i-adoption-inputs.js';
import type { IAdoptionRegenerationFixture } from './interfaces/i-adoption-regeneration-fixture.js';
import type { ICustomCodeSource } from './interfaces/i-custom-code-source.js';
import type { IReviewResolution } from './interfaces/i-review-resolution.js';
import { repositoryRoot } from './parity-run-support.js';

/** The version stainlex writes into a new SDK, which G0 carries at the manifest's version instead. */
const firstVersion = '0.1.0-alpha.1';

/** G0's author: the customer's former codegen bot, never the hosted Stainless bot. */
const generatedAuthor = 'acme-codegen-legacy[bot]';

/** The customer, who writes custom code and releases on `next`. */
const customerAuthor = 'sdk-owner';

/** The identity adopt commits G1 as (`--bot-identity`). */
const botIdentity = 'acme-codegen[bot] <codegen@example.invalid>';

/** The action inputs of every build: none set, failing on an Error as the CLI's default does. */
const buildModeInputs: IActionInputs = {
  values: new Map<string, string>(),
  failOn: FailOnThreshold.error,
  guessConfig: false,
  multipleCommitMessages: null,
  makeComment: false,
  ignoredInputs: [],
};

/**
 * The freeze `--frozen-at` names: a fixed instant after every commit the repository is built with,
 * so each run passes the same arguments (P3).
 */
const frozenAt = '2099-01-01T00:00:00.000Z';

/** Checks `adopt --format json` output against the CLI's own result schema. */
const ajv = new Ajv({ allErrors: true });
const isAdoptJsonReport = ajv.compile<IAdoptJsonReport>(adoptResultSchema);

/** The branches a conflict review opens with (F37). */
const reviewHead = 'generated--merge-conflict';
const reviewBase = 'integrated--merge-conflict';

/**
 * One adoption fixture's constructed repository for task 641: G0 on `generated`, N0 on `next` with
 * the custom code and the customer's release files, a bare mirror that refuses non-fast-forward
 * pushes, and the scripted GitHub API as the forge. It runs the real `stainlex adopt --push` in
 * process through `CliProgramService`, and M6's `build --integrate --push` chain through the action's
 * `build` mode, whose GitHub review host opens each conflict review as a pull request (ruling G3).
 *
 * @remarks
 * - **G0 is constructed** (labelled): stainlex's own build of the pinned spec and config at the
 *   manifest's version, as if Stainless's last output were stainlex's. A real adoption of the pinned
 *   tree refuses on public drift today (see the fixture's `pinnedTreeRefusals`), so no G1 could be
 *   regenerated from it.
 * - The mirror sits at `remotes/<owner>/<repo>.git`, so its path ends in the target's
 *   `production_repo`, as adopt's push check and `build --integrate`'s clone check require.
 * - Every git command here runs with an isolated environment and `core.autocrlf=false`.
 */
export class AdoptionRegenerationRepository {
  /** The working clone: adopt's source repository and `build --integrate`'s output path. */
  readonly workingPath: string;
  /** The bare mirror, the clone's `origin`. */
  readonly mirrorPath: string;
  /** G0 and N0, on the mirror before adoption. */
  before: [string, string] = ['', ''];
  /** The anchor texts the overlay's generated-line edits find. */
  readonly overlayAnchors: Pick<ICustomCodeSource, 'anchorDescription' | 'anchorOperationPath'>;

  private readonly owner: string;
  /** How many CLI runs the repository made: each run's output is kept as `run-<n>-<command>.txt`. */
  private runCount = 0;
  private readonly repo: string;

  /**
   * @param root - the fixture's scratch directory.
   * @param fixture - the fixture.
   * @param api - the scripted GitHub API, the forge.
   * @param baseline - what G0 is, which decides the config adopt is given.
   */
  private constructor(
    private readonly root: string,
    private readonly fixture: IAdoptionRegenerationFixture,
    private readonly api: IScriptedGithubApi,
    private readonly baseline: AdoptionBaseline,
  ) {
    [this.owner = '', this.repo = ''] = fixture.productionRepo.split('/');
    this.workingPath = join(root, this.owner, this.repo);
    this.mirrorPath = join(root, 'remotes', this.owner, `${this.repo}.git`);
    this.overlayAnchors = readOverlayAnchors(readPinnedInputs(fixture));
  }

  /**
   * Builds G0, writes N0 and the mirror, and makes each pull request's head follow the mirror.
   *
   * @param root - the fixture's scratch directory, recreated.
   * @param fixture - the fixture.
   * @param api - the scripted GitHub API.
   * @param baseline - what G0 is.
   * @returns the repository, before adoption.
   */
  static async create(
    root: string,
    fixture: IAdoptionRegenerationFixture,
    api: IScriptedGithubApi,
    baseline: AdoptionBaseline,
  ): Promise<AdoptionRegenerationRepository> {
    rmSync(root, { recursive: true, force: true });
    mkdirSync(join(root, 'start'), { recursive: true });
    const inputs = readPinnedInputs(fixture);
    const pinnedTree = join(repositoryRoot, fixture.pinnedTree);
    let g0Tree = pinnedTree;
    if (baseline === AdoptionBaseline.constructed) {
      g0Tree = await buildBaseline(join(root, 'baseline'), inputs, fixture.target);
      writeReleasedVersion(
        join(g0Tree, fixture.implicitVersionFile),
        readManifestVersion(pinnedTree),
      );
    }
    const repository = new AdoptionRegenerationRepository(root, fixture, api, baseline);
    repository.writeBranches(g0Tree);
    api.trackBranchTips((branch) => repository.readMirrorTip(branch) ?? '0'.repeat(40));
    return repository;
  }

  /**
   * Runs `stainlex adopt <clone> --push` for real with the pinned spec and config: the pinned config's
   * own bytes when G0 is the pinned tree, else the config G0 was built from (its `skippedTargets`
   * marked skipped).
   *
   * @returns the run.
   */
  adopt(): Promise<IAdoptionCliRun> {
    let configPath = join(repositoryRoot, this.fixture.configPath);
    if (this.baseline === AdoptionBaseline.constructed) {
      configPath = join(this.root, 'stainless.yml');
      writeFileSync(configPath, readPinnedInputs(this.fixture).configText);
    }
    return this.runCli(join(this.root, 'start'), [
      'adopt',
      this.workingPath,
      '--frozen-at',
      frozenAt,
      '--spec',
      join(repositoryRoot, this.fixture.specPath),
      '--config',
      configPath,
      '--bot-identity',
      botIdentity,
      '--push',
      '--format',
      'json',
    ]);
  }

  /**
   * Merges the adoption pull request the way GitHub does with a fast-forward: the mirror's `next`
   * moves to N1, the forge marks it merged, and the clone's local branches follow the mirror, its
   * checkout detached so `build --integrate` moves no checked-out branch.
   *
   * @param pullNumber - the adoption pull request.
   */
  mergeAdoption(pullNumber: number): void {
    const n1 = this.gitMirror(['rev-parse', 'refs/heads/stainlex/adopt']);
    this.gitMirror(['update-ref', 'refs/heads/next', n1, this.before[1]]);
    this.api.mergePull(this.owner, this.repo, pullNumber, n1);
    this.gitWorking(['fetch', '--quiet', 'origin']);
    this.gitWorking(['checkout', '--quiet', '--detach']);
    for (const branch of ['generated', 'next']) {
      this.gitWorking(['branch', '--force', branch, `origin/${branch}`]);
    }
  }

  /**
   * Makes the release branch the customer's repository already has: `main` at the release commit N0
   * (tagged with the manifest's version), where the release PR lands. The pinned trees carry no
   * branches, so this is part of the constructed layout.
   *
   * @param branch - the release branch.
   */
  createReleaseBranch(branch: string): void {
    this.gitMirror(['update-ref', `refs/heads/${branch}`, this.before[1]]);
    this.gitWorking(['fetch', '--quiet', 'origin']);
  }

  /**
   * Commits an empty commit as the customer on `next` and pushes it fast-forward, as a merged
   * change does; the release PR reads only its message.
   *
   * @param message - the Conventional Commit message.
   */
  commitToNext(message: string): void {
    this.gitWorking(['checkout', '--quiet', 'next']);
    this.commitAll(message);
    this.gitWorking(['push', '--quiet', 'origin', 'next']);
    this.gitWorking(['checkout', '--quiet', '--detach']);
  }

  /**
   * Merges a release PR's head into the release branch with a merge commit, as GitHub's merge
   * button does, marks its pull request merged on the forge, and deletes its head branch, as
   * GitHub's auto-delete does.
   *
   * @param head - the release PR's head branch.
   * @param releaseBranch - the branch it merges into.
   * @returns the merge commit.
   * @throws Error when the forge holds no open pull request from `head`.
   */
  mergeReleasePull(head: string, releaseBranch: string): string {
    const pull = this.listPulls().find((each) => each.state === 'open' && each.head.ref === head);
    if (pull === undefined) {
      throw new Error(`no open pull request from ${head}`);
    }
    this.gitWorking(['fetch', '--quiet', 'origin']);
    this.gitWorking(['checkout', '--quiet', '-B', releaseBranch, `origin/${releaseBranch}`]);
    this.gitWorking(['merge', '--quiet', '--no-ff', '-m', 'Merge release', `origin/${head}`]);
    this.gitWorking(['push', '--quiet', 'origin', releaseBranch]);
    const merge = this.gitWorking(['rev-parse', 'HEAD']);
    this.gitWorking(['checkout', '--quiet', '--detach']);
    this.api.mergePull(this.owner, this.repo, pull.number, merge);
    this.gitMirror(['update-ref', '-d', `refs/heads/${head}`]);
    this.gitWorking(['fetch', '--quiet', '--prune', 'origin']);
    return merge;
  }

  /**
   * Runs M6's `build --integrate --push` on the clone from a spec and config, through the action's
   * `build` mode (586-F): the same integrate chain the CLI runs, with the GitHub review host at the
   * target's repository, so a conflict review is a pull request on the scripted API. The CLI's own
   * `build --integrate` reviews on `LocalGitHost` (branches only, no forge request). The SDK's tests
   * are skipped, as `--skip-tests` does; the type-check vet still runs.
   *
   * @param inputs - the spec and config the build reads.
   * @returns the build's diagnostics and its failure, if any.
   */
  async integrate(inputs: IAdoptionInputs): Promise<IActionModeOutcome> {
    const workspace = join(this.root, 'workspace');
    if (!existsSync(join(workspace, '.git'))) {
      // The build diffs from the checkout's first parent for its commit message (F38), so the
      // workspace's history starts at the pinned inputs G0 was built from.
      this.writeWorkspace(workspace, readPinnedInputs(this.fixture));
      this.git(workspace, ['init', '--quiet', '--initial-branch=main']);
      this.commitWorkspace(workspace, 'the pinned inputs');
    }
    this.writeWorkspace(workspace, inputs);
    this.commitWorkspace(workspace, `the inputs of run ${String(this.runCount + 1)}`);
    const core = createStainlexCore({
      clock: { now: () => new Date(0) },
      random: { nextFloat: () => 0.5 },
    });
    const testsSkipped: Pick<IStainlexCore, 'build' | 'diff'> = {
      build: (request) => core.build({ ...request, isTestStepSkipped: true }),
      diff: (request) => core.diff(request),
    };
    const buildMode = createBuildModeRunner(
      testsSkipped,
      new ActionInputService(),
      workspace,
      new ChildProcessService(new EnvService(), childProcessKillGraceMs),
    );
    const outcome = await buildMode.run(buildModeInputs, {
      [repositoryVariable]: this.fixture.productionRepo,
      [apiUrlVariable]: this.api.origin,
      [tokenVariable]: 'token',
    });
    this.runCount += 1;
    writeFileSync(
      join(this.root, `run-${String(this.runCount).padStart(2, '0')}-build.json`),
      `${JSON.stringify({ error: outcome.error?.message ?? null, diagnostics: outcome.diagnostics }, null, 2)}\n`,
    );
    return outcome;
  }

  /**
   * Writes a spec, a config and the workspace file that points the target at the working clone.
   *
   * @param workspace - the API repository's checkout.
   * @param inputs - the spec and config.
   */
  private writeWorkspace(workspace: string, inputs: IAdoptionInputs): void {
    mkdirSync(join(workspace, '.stainless'), { recursive: true });
    writeFileSync(join(workspace, 'openapi.yml'), inputs.specText);
    writeFileSync(join(workspace, 'stainless.yml'), inputs.configText);
    writeFileSync(
      join(workspace, '.stainless', 'workspace.json'),
      `${JSON.stringify(
        {
          openapi_spec: '../openapi.yml',
          stainless_config: '../stainless.yml',
          targets: {
            [this.fixture.target]: { output_path: this.workingPath.replaceAll('\\', '/') },
          },
        },
        null,
        2,
      )}\n`,
    );
  }

  /**
   * Commits the API repository's checkout as the customer, an empty commit when nothing changed, so
   * every build has a first parent to diff from.
   *
   * @param workspace - the API repository's checkout.
   * @param message - the commit message.
   */
  private commitWorkspace(workspace: string, message: string): void {
    this.git(workspace, ['add', '--all']);
    this.git(workspace, ['commit', '--quiet', '--allow-empty', '-m', message]);
  }

  /**
   * Resolves an open conflict review as a human keeping the custom side does: in a fresh clone of
   * the mirror, merges the review's head into its base with `-X ours` (every conflicting hunk keeps
   * the integrated side, every other generated change lands), pushes the base fast-forward, and
   * marks the review's pull request on the forge merged.
   *
   * @param regeneration - the regeneration that opened it, which names the scratch clone.
   * @param excludedPaths - the paths the custom-code comparison leaves out.
   * @returns the resolved paths and the custom code the human kept in them.
   * @throws Error when the forge holds no open pull request for the review.
   */
  resolveReview(regeneration: number, excludedPaths: readonly string[]): IReviewResolution {
    const reviewPath = join(this.root, `review-${String(regeneration)}`);
    rmSync(reviewPath, { recursive: true, force: true });
    this.git(this.root, ['clone', '--quiet', '--branch', reviewBase, this.mirrorPath, reviewPath]);
    const base = this.git(reviewPath, ['merge-base', 'HEAD', `origin/${reviewHead}`]);
    const ours = this.git(reviewPath, ['diff', '--name-only', base, 'HEAD']).split('\n');
    const theirs = this.git(reviewPath, ['diff', '--name-only', base, `origin/${reviewHead}`]);
    const resolved = theirs.split('\n').filter((path) => path !== '' && ours.includes(path));
    this.git(reviewPath, [
      'merge',
      '--quiet',
      '--no-ff',
      '--no-edit',
      '-X',
      'ours',
      `origin/${reviewHead}`,
    ]);
    this.git(reviewPath, ['push', '--quiet', 'origin', reviewBase]);
    const pull = this.listPulls().find(
      ({ state, head }) => state === 'open' && head.ref === reviewHead,
    );
    if (pull === undefined) {
      throw new Error(`no open pull request from ${reviewHead}`);
    }
    this.api.mergePull(
      this.owner,
      this.repo,
      pull.number,
      this.git(reviewPath, ['rev-parse', 'HEAD']),
    );
    const keptCustomCode = readCustomCode(
      reviewPath,
      `origin/${reviewHead}`,
      'HEAD',
      excludedPaths,
    ).filter(({ path }) => resolved.includes(path));
    return { resolvedPaths: resolved, keptCustomCode };
  }

  /**
   * Tells whether the mirror holds a conflict review's branch pair.
   *
   * @returns whether both `generated--merge-conflict` and `integrated--merge-conflict` exist.
   */
  hasReviewBranches(): boolean {
    return this.readMirrorTip(reviewHead) !== null && this.readMirrorTip(reviewBase) !== null;
  }

  /**
   * Lists the forge's pull requests for the repository.
   *
   * @returns them, in the order opened.
   */
  listPulls(): ReturnType<IScriptedGithubApi['listPulls']> {
    return this.api.listPulls(this.owner, this.repo);
  }

  /**
   * Reads a branch's tip on the mirror.
   *
   * @param branch - the branch.
   * @returns its commit, or `null` when the mirror has no such branch.
   */
  readMirrorTip(branch: string): string | null {
    const child = this.spawnGit(this.mirrorPath, [
      'rev-parse',
      '--verify',
      '--quiet',
      `refs/heads/${branch}`,
    ]);
    return child.status === 0 ? child.stdout.trim() : null;
  }

  /**
   * Tells whether one commit is an ancestor of another on the mirror: a fast-forward move.
   *
   * @param ancestor - the older tip.
   * @param descendant - the newer tip.
   * @returns whether it is.
   */
  isAncestor(ancestor: string, descendant: string): boolean {
    return (
      this.spawnGit(this.mirrorPath, ['merge-base', '--is-ancestor', ancestor, descendant])
        .status === 0
    );
  }

  /**
   * Runs git on the mirror.
   *
   * @param args - the subcommand and its arguments.
   * @returns stdout, trimmed.
   */
  gitMirror(args: readonly string[]): string {
    return this.git(this.mirrorPath, args);
  }

  /**
   * Commits G0 on `generated` and N0 on `next`, tags the release, and makes the mirror.
   *
   * @param g0Tree - G0's tree.
   */
  private writeBranches(g0Tree: string): void {
    const { fixture } = this;
    mkdirSync(this.workingPath, { recursive: true });
    this.gitAs(this.workingPath, generatedAuthor, [
      'init',
      '--quiet',
      '--initial-branch=generated',
    ]);
    cpSync(g0Tree, this.workingPath, { recursive: true });
    this.gitAs(this.workingPath, generatedAuthor, ['add', '--all']);
    this.gitAs(this.workingPath, generatedAuthor, [
      'commit',
      '--quiet',
      '-m',
      'chore: update generated SDK',
    ]);
    this.gitAs(this.workingPath, customerAuthor, ['checkout', '--quiet', '-b', 'next']);
    layCustomCode(this.workingPath, {
      realDirectories: fixture.realCustomDirectories,
      pinnedTree: join(repositoryRoot, fixture.pinnedTree),
      overlayLanguage: fixture.overlayLanguage,
      ...this.overlayAnchors,
    });
    this.commitAll('feat: custom code');
    for (const file of fixture.releaseFiles) {
      cpSync(join(repositoryRoot, fixture.pinnedTree, file), join(this.workingPath, file));
    }
    const version = readManifestVersion(join(repositoryRoot, fixture.pinnedTree));
    this.commitAll(`release: ${version}`);
    this.gitAs(this.workingPath, customerAuthor, [
      'tag',
      '--annotate',
      `v${version}`,
      '-m',
      'release',
    ]);
    mkdirSync(join(this.mirrorPath, '..'), { recursive: true });
    this.git(this.root, ['clone', '--quiet', '--mirror', this.workingPath, this.mirrorPath]);
    this.gitMirror(['config', 'receive.denyNonFastForwards', 'true']);
    this.gitWorking(['remote', 'add', 'origin', this.mirrorPath]);
    this.gitWorking(['fetch', '--quiet', 'origin']);
    this.before = [
      this.gitMirror(['rev-parse', 'generated']),
      this.gitMirror(['rev-parse', 'next']),
    ];
  }

  /**
   * Commits everything in the working clone as the customer.
   *
   * @param message - the commit message.
   */
  private commitAll(message: string): void {
    this.gitAs(this.workingPath, customerAuthor, ['add', '--all']);
    this.gitAs(this.workingPath, customerAuthor, [
      'commit',
      '--quiet',
      '--allow-empty',
      '-m',
      message,
    ]);
  }

  /**
   * Runs the CLI in process with the real pipeline and a fixed clock; the spec points `GITHUB_API_URL`
   * and `GITHUB_TOKEN` at the scripted forge.
   *
   * @param cwd - where it runs.
   * @param args - the arguments after `stainlex`.
   * @returns the run.
   */
  private async runCli(cwd: string, args: readonly string[]): Promise<IAdoptionCliRun> {
    const reporter = new CapturingReporter();
    const exitCode = await new CliProgramService(
      () =>
        createStainlexCore({ clock: { now: () => new Date(0) }, random: { nextFloat: () => 0.5 } }),
      reporter,
      new ExitCodeService(),
      new FakeHostProcess(),
    ).run(['node', 'stainlex', ...args], cwd);
    this.runCount += 1;
    writeFileSync(
      join(this.root, `run-${String(this.runCount).padStart(2, '0')}-${args[0] ?? ''}.txt`),
      `exit ${String(exitCode)}
${reporter.stdout}
--- stderr
${reporter.stderr}`,
    );
    const report: unknown = JSON.parse(reporter.stdout);
    if (!isAdoptJsonReport(report)) {
      throw new Error(`adopt printed no valid report: ${ajv.errorsText(isAdoptJsonReport.errors)}`);
    }
    return { exitCode, report, stderr: reporter.stderr };
  }

  /**
   * Runs git in the working clone.
   *
   * @param args - the subcommand and its arguments.
   * @returns stdout, trimmed.
   */
  private gitWorking(args: readonly string[]): string {
    return this.git(this.workingPath, args);
  }

  /**
   * Runs git as the customer, failing on a non-zero exit.
   *
   * @param cwd - where it runs.
   * @param args - the subcommand and its arguments.
   * @returns stdout, trimmed.
   */
  private git(cwd: string, args: readonly string[]): string {
    return this.gitAs(cwd, customerAuthor, args);
  }

  /**
   * Runs git as one identity, failing on a non-zero exit.
   *
   * @param cwd - where it runs.
   * @param name - the author and committer name.
   * @param args - the subcommand and its arguments.
   * @returns stdout, trimmed.
   */
  private gitAs(cwd: string, name: string, args: readonly string[]): string {
    const child = this.spawnGit(cwd, args, name);
    if (child.status !== 0) {
      throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${child.stderr}`);
    }
    return child.stdout.trim();
  }

  /**
   * Spawns git with an isolated environment.
   *
   * @param cwd - where it runs.
   * @param args - the subcommand and its arguments.
   * @param name - the author and committer name.
   * @returns the finished child.
   */
  private spawnGit(
    cwd: string,
    args: readonly string[],
    name = customerAuthor,
  ): ReturnType<typeof spawnSync> & { stdout: string; stderr: string } {
    const email = `${name.replace(/\W/gu, '')}@example.invalid`;
    return spawnSync('git', ['-c', 'core.autocrlf=false', ...args], {
      cwd,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      env: new EnvService().resolveIsolatedEnvironment({
        GIT_AUTHOR_NAME: name,
        GIT_AUTHOR_EMAIL: email,
        GIT_COMMITTER_NAME: name,
        GIT_COMMITTER_EMAIL: email,
      }),
    });
  }
}

/**
 * Reads a fixture's pinned spec and config, the config with the fixture's `skippedTargets` marked
 * skipped: what G0, the rebuild and every regeneration are built from.
 *
 * @param fixture - the fixture.
 * @returns their texts.
 */
export function readPinnedInputs(fixture: IAdoptionRegenerationFixture): IAdoptionInputs {
  return {
    specText: readFileSync(join(repositoryRoot, fixture.specPath), 'utf8'),
    configText: skipTargets(
      readFileSync(join(repositoryRoot, fixture.configPath), 'utf8'),
      fixture.skippedTargets,
    ),
  };
}

/**
 * Marks targets `skip: true` in a config, so a build writes none of them. Each `skip: true` line is
 * inserted as the target block's first key, at its keys' indentation; every other byte of the config
 * is kept as it was.
 *
 * @param configText - the config.
 * @param targets - the targets to skip.
 * @returns the config with each one skipped; the config itself when there are none.
 * @throws Error when a target is not a block map in the config's `targets`.
 */
function skipTargets(configText: string, targets: readonly string[]): string {
  const config = parseDocument(configText);
  const offsets = targets.map((target) => {
    const block = config.getIn(['targets', target], true);
    if (!isMap(block) || block.flow === true || block.range === undefined || block.range === null) {
      throw new Error(`targets.${target} is no block map in the config`);
    }
    return block.range[0];
  });
  let text = configText;
  for (const offset of [...offsets].sort((left, right) => right - left)) {
    const indentation = ' '.repeat(offset - text.lastIndexOf('\n', offset - 1) - 1);
    text = `${text.slice(0, offset)}skip: true\n${indentation}${text.slice(offset)}`;
  }
  return text;
}

/**
 * Reads the released version from a tree's `.release-please-manifest.json`.
 *
 * @param tree - the tree.
 * @returns the version of its root package.
 */
function readManifestVersion(tree: string): string {
  const version: unknown = parseDocument(
    readFileSync(join(tree, '.release-please-manifest.json'), 'utf8'),
  ).get('.');
  if (typeof version !== 'string') {
    throw new Error(`${tree} has no root package version in its manifest`);
  }
  return version;
}

/**
 * Builds G0's tree: stainlex's own build of the pinned inputs through core, with its first version
 * replaced by the manifest's in every file that carries it.
 *
 * @param directory - where the export and the build go.
 * @param inputs - the pinned spec and config.
 * @param target - the target to write.
 * @returns the built tree.
 * @throws Error when the build wrote no tree for the target.
 */
async function buildBaseline(
  directory: string,
  inputs: IAdoptionInputs,
  target: string,
): Promise<string> {
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'openapi.yml'), inputs.specText);
  writeFileSync(join(directory, 'stainless.yml'), inputs.configText);
  const outputRoot = join(directory, 'output');
  const outcome = await createStainlexCore({
    clock: { now: () => new Date(0) },
    random: { nextFloat: () => 0.5 },
  }).build({
    startDirectory: directory,
    configOverride: 'stainless.yml',
    specOverrides: ['openapi.yml'],
    isVerbose: false,
    allowRemoteRefs: false,
    failOn: FailOnThreshold.never,
    isTestStepSkipped: true,
    isIntegrating: false,
    isPushing: false,
    isResuming: false,
    scratchOutputRoot: outputRoot,
  });
  if (!outcome.writtenTargets.some((written) => written.target === target)) {
    throw new Error(`the baseline build wrote no ${target} SDK`);
  }
  return join(outputRoot, target);
}

/**
 * Writes the released version into G0's package manifest (`package.json`, `pyproject.toml`), where
 * T1 writes the manifest's version too: its `version` key's value, `"version": "…"` or
 * `version = "…"`. Other files that carry stainlex's first version keep it, as T1's do: their
 * extra-files entries have no version marker (`Release/ExtraFileNotUpdated`, observed on the first
 * adoption run).
 *
 * @param manifestPath - the package manifest in G0's tree.
 * @param version - the released version.
 * @throws Error when the manifest's `version` key does not hold stainlex's first version.
 */
function writeReleasedVersion(manifestPath: string, version: string): void {
  const manifest = readFileSync(manifestPath, 'utf8');
  const versionKey = /("?version"?\s*[=:]\s*)"([^"]*)"/u;
  if (versionKey.exec(manifest)?.[2] !== firstVersion) {
    throw new Error(`${manifestPath} has no version key holding ${firstVersion}`);
  }
  writeFileSync(manifestPath, manifest.replace(versionKey, `$1"${version}"`));
}
