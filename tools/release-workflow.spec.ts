import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { type Document, isMap, isScalar, isSeq, parseDocument } from 'yaml';

import { stainlexVersion } from '../packages/core/src/constants/stainlex-version.constant.ts';
import type {
  IWorkflowConcurrency,
  IWorkflowJob,
  IWorkflowStep,
  IWorkflowValues,
} from './interfaces/ci-workflow.interface.ts';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const releaseText = readFileSync(join(repositoryRoot, '.github/workflows/release.yml'), 'utf8');
const releaseWorkflow = parseDocument(releaseText);
const ciText = readFileSync(join(repositoryRoot, '.github/workflows/ci.yml'), 'utf8');
const ciWorkflow = parseDocument(ciText);

/** The step of the `version` job that checks the tag ref and the version (run with bash below). */
const versionCheckStepName = 'Check the tag and stainlexVersion';

/** The permissions each release job needs, and nothing more (R5: least privilege). */
const jobPermissions: Readonly<Record<string, IWorkflowValues>> = {
  version: { contents: 'read' },
  gate: { contents: 'read' },
  build: { contents: 'read' },
  npm: { contents: 'read', 'id-token': 'write' },
  image: { contents: 'read', packages: 'write', 'id-token': 'write' },
  'github-release': { contents: 'write' },
};

/**
 * Reads a YAML scalar node as text.
 *
 * @param node - the node, of any kind.
 * @returns the scalar's value as a string, or `undefined` when the node is absent or not a scalar.
 */
function readScalar(node: unknown): string | undefined {
  return isScalar(node) ? String(node.value) : undefined;
}

/**
 * Reads a YAML map of scalars, such as `permissions`, `with` or `env`.
 *
 * @param node - the map node; absent or not a map reads as empty.
 * @returns each key with its value as a string.
 */
function readValues(node: unknown): IWorkflowValues {
  if (!isMap(node)) return {};
  return Object.fromEntries(
    node.items.map((pair) => [readScalar(pair.key) ?? '', readScalar(pair.value) ?? '']),
  );
}

/**
 * Reads one step of a job, narrowing each YAML node rather than casting the parse result.
 *
 * @param node - the step's map node.
 * @returns the step's name, action, script, inputs and environment.
 */
function readStep(node: unknown): IWorkflowStep {
  if (!isMap(node)) throw new Error('A workflow step is not a map.');
  return {
    name: readScalar(node.get('name', true)),
    uses: readScalar(node.get('uses', true)),
    run: readScalar(node.get('run', true)),
    with: readValues(node.get('with', true)),
    env: readValues(node.get('env', true)),
  };
}

/**
 * Reads every job of a workflow.
 *
 * @param workflow - the parsed workflow.
 * @returns the jobs in file order.
 */
function readJobs(workflow: Document): IWorkflowJob[] {
  const jobsNode = workflow.get('jobs', true);
  if (!isMap(jobsNode)) throw new Error('The workflow has no jobs map.');
  return jobsNode.items.map((pair) => {
    const jobNode = pair.value;
    if (!isMap(jobNode)) throw new Error('A workflow job is not a map.');
    const needsNode = jobNode.get('needs', true);
    const stepsNode = jobNode.get('steps', true);
    const permissionsNode = jobNode.get('permissions', true);
    return {
      id: readScalar(pair.key) ?? '',
      uses: readScalar(jobNode.get('uses', true)),
      needs: isSeq(needsNode)
        ? needsNode.items.map((item) => readScalar(item) ?? '')
        : [readScalar(needsNode)].filter((need) => need !== undefined),
      permissions: permissionsNode === undefined ? undefined : readValues(permissionsNode),
      passesSecrets: jobNode.has('secrets'),
      steps: isSeq(stepsNode) ? stepsNode.items.map(readStep) : [],
    };
  });
}

/**
 * Reads a workflow's top-level `concurrency`.
 *
 * @param workflow - the parsed workflow.
 * @returns its group and whether a newer run cancels an older one.
 */
function readConcurrency(workflow: Document): IWorkflowConcurrency {
  return {
    group: readScalar(workflow.getIn(['concurrency', 'group'], true)) ?? '',
    cancelInProgress:
      readScalar(workflow.getIn(['concurrency', 'cancel-in-progress'], true)) === 'true',
  };
}

/**
 * Lists the jobs that run after a job, directly or through other jobs' `needs`.
 *
 * @param jobs - every job of the workflow.
 * @param jobId - the job to start from.
 * @returns the ids of the jobs that wait on it.
 */
function listJobsAfter(jobs: readonly IWorkflowJob[], jobId: string): string[] {
  const after = new Set<string>([jobId]);
  let grew = true;
  while (grew) {
    const before = after.size;
    for (const job of jobs) {
      if (job.needs.some((need) => after.has(need))) after.add(job.id);
    }
    grew = after.size !== before;
  }
  after.delete(jobId);
  return [...after];
}

const releaseJobs = readJobs(releaseWorkflow);
const releaseSteps = releaseJobs.flatMap((job) => job.steps);
const versionCheckRun = releaseSteps.find((step) => step.name === versionCheckStepName)?.run ?? '';

/**
 * Runs the `version` job's check script with bash from the repository root.
 *
 * @param version - the `version` input.
 * @param ref - the ref the run is on (`GITHUB_REF`).
 * @returns the script's exit status.
 */
function runVersionCheck(version: string, ref: string): number | null {
  const script = `export VERSION='${version}' GITHUB_REF='${ref}'\n${versionCheckRun}`;
  return spawnSync('bash', ['-c', script], { cwd: repositoryRoot, encoding: 'utf8' }).status;
}

describe('the release workflow', () => {
  it('pins every external action by a full commit SHA', () => {
    const external = releaseSteps
      .map((step) => step.uses ?? '')
      .filter((uses) => uses !== '' && !uses.startsWith('./'));
    expect(external.length).toBeGreaterThan(0);
    expect(external.filter((uses) => !/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/u.test(uses))).toEqual([]);
    const usesLines = releaseText.split('\n').filter((line) => /^\s*(- )?uses: [^.]/u.test(line));
    expect(usesLines.filter((line) => !/@[0-9a-f]{40} # v\d/u.test(line))).toEqual([]);
  });

  it('keeps credentials out of every checkout', () => {
    const checkouts = releaseSteps.filter(
      (step) => step.uses?.startsWith('actions/checkout@') === true,
    );
    expect(checkouts.length).toBeGreaterThan(0);
    expect(checkouts.map((step) => step.with['persist-credentials'])).toEqual(
      checkouts.map(() => 'false'),
    );
  });

  it('gives each job only the permissions it needs', () => {
    expect(readValues(releaseWorkflow.get('permissions', true))).toEqual({});
    expect(isMap(releaseWorkflow.get('permissions', true))).toBe(true);
    for (const job of releaseJobs) {
      expect(job.permissions, job.id).toEqual(jobPermissions[job.id]);
      const checksOut = job.steps.some(
        (step) => step.uses?.startsWith('actions/checkout@') === true,
      );
      if (checksOut) expect(job.permissions?.contents, job.id).toMatch(/^(read|write)$/u);
    }
  });

  it('packs the tarball once and hands the same file to every later job', () => {
    const packingJobs = releaseJobs.filter((job) =>
      job.steps.some((step) => step.run?.includes('pnpm pack:cli') === true),
    );
    expect(packingJobs.map((job) => job.id)).toEqual(['build']);
    const build = packingJobs[0];
    const upload = build?.steps.find(
      (step) => step.uses?.startsWith('actions/upload-artifact@') === true,
    );
    expect(upload?.with.path).toMatch(
      /^apps\/cli\/release\/stainlex-cli-\$\{\{ inputs\.version \}\}\.tgz$/mu,
    );
    expect(upload?.with.path).toContain('apps/cli/release/SHA256SUMS');
    expect(build?.steps.some((step) => step.run?.includes('> SHA256SUMS') === true)).toBe(true);
    const installsAfterBuild = releaseJobs
      .filter((job) => listJobsAfter(releaseJobs, 'build').includes(job.id))
      .filter((job) =>
        job.steps.some(
          (step) =>
            step.run?.includes('pnpm install') === true ||
            step.uses === './.github/actions/setup-workspace',
        ),
      );
    expect(installsAfterBuild.map((job) => job.id)).toEqual([]);
  });

  it('runs the full CI before building', () => {
    const gate = releaseJobs.find((job) => job.id === 'gate');
    expect(gate?.uses).toBe('./.github/workflows/ci.yml');
    expect(gate?.passesSecrets).toBe(false);
    expect(listJobsAfter(releaseJobs, 'gate')).toContain('build');
    expect(ciWorkflow.hasIn(['on', 'workflow_call'])).toBe(true);
    // TODO(1123): uncomment once task 1123 adds the `release-tarball` e2e shard to ci.yml.
    // expect(ciText).toMatch(/^ {10}- name: release-tarball$/mu);
  });

  it('refuses a version that differs from stainlexVersion', () => {
    expect(runVersionCheck(stainlexVersion, `refs/tags/v${stainlexVersion}`)).toBe(0);
    expect(runVersionCheck('9.9.9', 'refs/tags/v9.9.9')).not.toBe(0);
  });

  it('runs only on the plain tag ref refs/tags/v<version>', () => {
    expect(runVersionCheck(stainlexVersion, 'refs/heads/main')).not.toBe(0);
    expect(runVersionCheck(stainlexVersion, `refs/tags/stainlex-v${stainlexVersion}`)).not.toBe(0);
    expect(runVersionCheck(stainlexVersion, `refs/tags/${stainlexVersion}`)).not.toBe(0);
  });

  it('reads dry-run as a boolean input', () => {
    const dryRun = readValues(
      releaseWorkflow.getIn(['on', 'workflow_dispatch', 'inputs', 'dry-run'], true),
    );
    expect(dryRun.type).toBe('boolean');
    expect(dryRun.default).toBe('true');
    expect(releaseText).not.toContain('github.event.inputs');
    expect(releaseText).not.toMatch(/inputs\[/u);
  });

  it('never shares a concurrency group with ci.yml', () => {
    const release = readConcurrency(releaseWorkflow);
    const ci = readConcurrency(ciWorkflow);
    expect(release).toEqual({ group: 'release', cancelInProgress: false });
    expect(ci.group).not.toBe(release.group);
    // A called workflow sees the caller's `github` context, so the gate's CI run is grouped under
    // "Release", never with a CI run started by hand on the same ref (which would cancel it).
    expect(ci.group).toMatch(/\$\{\{ github\.workflow \}\}/u);
    expect(releaseJobs.filter((job) => job.id !== 'gate').map((job) => job.uses)).not.toContain(
      './.github/workflows/ci.yml',
    );
  });
});
