import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { honouredActionInputs } from '../constants/action-inputs.constant.js';
import { releaseModeInputs } from '../constants/release-mode.constant.js';
import type { IWorkflowTemplate } from '../interfaces/i-workflow-template.js';

const template = readFileSync(
  fileURLToPath(new URL('../../templates/release-workflow.yml', import.meta.url)),
  'utf8',
);
const workflow = parse(template) as IWorkflowTemplate;

describe('the release workflow template', () => {
  it('owns exactly a push to next and the edited and closed pull request actions', () => {
    expect(workflow.on).toEqual({
      push: { branches: ['next'] },
      pull_request: { types: ['edited', 'closed'] },
    });
  });

  it('can write contents and pull requests, and queues publishing apart from keeping the PR current', () => {
    expect(workflow.permissions).toEqual({ contents: 'write', 'pull-requests': 'write' });
    expect(workflow.concurrency).toEqual({
      group: `stainlex-release-\${{ github.event.action == 'closed' && 'publish' || 'update' }}`,
    });
  });

  it('gates pull request runs on the release head branch, a merge or a title edit', () => {
    const condition = workflow.jobs.release?.if ?? '';
    expect(condition).toContain(
      "startsWith(github.event.pull_request.head.ref, 'release-please--branches--')",
    );
    expect(condition).toContain('github.event.pull_request.merged');
    expect(condition).toContain('github.event.changes.title');
  });

  it('passes only inputs the release mode reads, and its token is not GITHUB_TOKEN', () => {
    const steps = workflow.jobs.release?.steps ?? [];
    const actionStep = steps.find((step) => step.uses?.endsWith('/release@<ref>') === true);
    const keys = Object.keys(actionStep?.with ?? {});
    expect(keys.sort()).toEqual([...releaseModeInputs].sort());
    keys.forEach((key) => {
      expect(honouredActionInputs.map((input) => input.name)).toContain(key);
    });
    expect(template).not.toContain('secrets.GITHUB_TOKEN');
  });
});
