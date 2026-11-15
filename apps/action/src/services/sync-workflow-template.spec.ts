import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { honouredActionInputs } from '../constants/action-inputs.constant.js';
import { syncModeInputs } from '../constants/sync-mode.constant.js';

const template = readFileSync(
  fileURLToPath(new URL('../../templates/sync-workflow.yml', import.meta.url)),
  'utf8',
);

/** The keys under the action step's `with:`, which are the template's lines indented eight spaces. */
const withKeys = [...template.matchAll(/^ {10}(\w+):/gm)].map((match) => match[1]);

describe('the sync workflow template', () => {
  it('runs on a schedule and on demand', () => {
    expect(template).toContain('schedule:');
    expect(template).toMatch(/cron: '[^']+'/);
    expect(template).toContain('workflow_dispatch:');
  });

  it('passes only inputs the sync mode reads, and every one it needs', () => {
    expect(withKeys.length).toBeGreaterThan(0);
    withKeys.forEach((key) => {
      expect(honouredActionInputs.map((input) => input.name)).toContain(key);
      expect(syncModeInputs).toContain(key);
    });
    expect(withKeys).toEqual(expect.arrayContaining(['spec_url', 'oas_path']));
  });
});
