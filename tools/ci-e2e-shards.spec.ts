import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

/** One entry of the e2e job's shard matrix. */
interface ICiShard {
  name: string;
  files: string;
}

/** The part of a CI workflow this spec reads: the e2e job's shard matrix. */
interface ICiWorkflow {
  jobs: { e2e: { strategy: { matrix: { shard: ICiShard[] } } } };
}

/** The e2e spec files, as `vitest run --project e2e <filter>` sees them. */
const e2eFiles = readdirSync(join(repositoryRoot, 'test/e2e')).filter((name) =>
  name.endsWith('.spec.ts'),
);

const workflow = parse(
  readFileSync(join(repositoryRoot, '.github/workflows/ci.yml'), 'utf8'),
) as ICiWorkflow;
const shards = workflow.jobs.e2e.strategy.matrix.shard.map(({ name, files }) => ({
  name,
  filters: files.split(/\s+/u).filter((filter) => filter !== ''),
}));

describe('the CI e2e shards', () => {
  it('put every e2e spec file in exactly one shard (a filter selects a file by substring)', () => {
    const shardsByFile = e2eFiles.map((file) => ({
      file,
      shards: shards
        .filter(({ filters }) => filters.some((filter) => file.includes(filter)))
        .map(({ name }) => name),
    }));

    expect(shardsByFile.filter(({ shards: owners }) => owners.length !== 1)).toEqual([]);
  });

  it('name no filter that selects nothing', () => {
    const staleFilters = shards.flatMap(({ name, filters }) =>
      filters
        .filter((filter) => !e2eFiles.some((file) => file.includes(filter)))
        .map((filter) => `${name}: ${filter}`),
    );

    expect(staleFilters).toEqual([]);
  });
});
