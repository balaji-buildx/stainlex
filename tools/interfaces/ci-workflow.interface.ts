/** One entry of the e2e job's shard matrix in `.github/workflows/ci.yml`. */
export interface ICiShard {
  name: string;
  /** Space-separated filters; `vitest run --project e2e` selects a file whose path contains one. */
  files: string;
}

/** A shard with its `files` split into filters. */
export interface ICiShardFilters {
  name: string;
  filters: string[];
}
