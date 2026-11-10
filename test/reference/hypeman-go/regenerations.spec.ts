import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { IReferenceRegeneration } from '../interfaces/i-reference-regeneration.js';

/** The pinned revisions, as committed. */
const regenerations = JSON.parse(
  readFileSync(fileURLToPath(new URL('regenerations.json', import.meta.url)), 'utf8'),
) as IReferenceRegeneration[];

describe('hypeman-go regenerations: the pinned kernel/hypeman revisions after ebac6953', () => {
  it('lists at least the ten revisions task 641 replays', () => {
    expect(regenerations.length).toBeGreaterThanOrEqual(10);
  });

  it('pins every revision by a full commit SHA and by MD5 and SHA-256 hex', () => {
    for (const regeneration of regenerations) {
      expect(regeneration.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(regeneration.configMd5).toMatch(/^[0-9a-f]{32}$/);
      expect(regeneration.specMd5).toMatch(/^[0-9a-f]{32}$/);
      expect(regeneration.configSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(regeneration.specSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('lists the revisions oldest first, all after the adopted ebac6953', () => {
    const adoptedAt = '2026-07-28T19:43:32Z';
    const dates = regenerations.map((regeneration) => regeneration.committedAt);
    expect(dates).toEqual([...dates].sort());
    expect(dates.every((date) => date > adoptedAt)).toBe(true);
  });

  it('never lists a commit twice', () => {
    const commits = regenerations.map((regeneration) => regeneration.commit);
    expect(new Set(commits).size).toBe(commits.length);
  });
});
