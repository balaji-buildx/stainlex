import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { isMap, isSeq, parseDocument } from 'yaml';

import type { ICiShard, ICiShardFilters } from './interfaces/ci-workflow.interface.ts';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));

/** The e2e spec files, as `vitest run --project e2e <filter>` sees them. */
const e2eFiles = readdirSync(join(repositoryRoot, 'test/e2e')).filter((name) =>
  name.endsWith('.spec.ts'),
);

/** Reads the e2e job's shard matrix, narrowing each YAML node rather than casting the parse result. */
const shardNode = parseDocument(
  readFileSync(join(repositoryRoot, '.github/workflows/ci.yml'), 'utf8'),
).getIn(['jobs', 'e2e', 'strategy', 'matrix', 'shard'], true);
if (!isSeq(shardNode)) {
  throw new Error('ci.yml has no jobs.e2e.strategy.matrix.shard list.');
}
const ciShards: ICiShard[] = shardNode.items.filter(isMap).map((item) => ({
  name: String(item.get('name')),
  files: String(item.get('files')),
}));
const shards: ICiShardFilters[] = ciShards.map(({ name, files }) => ({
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
