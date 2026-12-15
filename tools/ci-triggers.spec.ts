import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { IWorkflowTriggers } from './interfaces/ci-workflow.interface.ts';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const ci = parse(
  readFileSync(join(repositoryRoot, '.github/workflows/ci.yml'), 'utf8'),
) as IWorkflowTriggers;

describe('ci.yml triggers (the branch model, D141)', () => {
  it('runs exactly on PRs into main and develop, pushes to release/** and hotfix/**, and by hand', () => {
    expect(ci.on).toEqual({
      pull_request: { branches: ['main', 'develop'] },
      push: { branches: ['release/**', 'hotfix/**'] },
      workflow_dispatch: null,
    });
  });

  it('cancels an older run on the same ref, and keeps the one `CI` aggregate job', () => {
    expect(ci.concurrency['cancel-in-progress']).toBe(true);
    expect(ci.concurrency.group).toContain('github.ref');
    expect(ci.jobs.ci?.name).toBe('CI');
  });
});
