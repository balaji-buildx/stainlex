/** The environment file's repository paths: `GOMODCACHE`, which the other Go paths are relative to, and any others. */
export interface IGoRepositoryPaths extends Readonly<Record<string, string>> {
  /** The repo-local module cache, relative to the repository root. */
  readonly GOMODCACHE: string;
}

/**
 * `tools/seeds/go-environment.json`: the variables of every offline Go build, which the Go seed
 * (`tools/lib/go-environment.mjs`) and the conformance driver both read, so the two cannot drift.
 */
export interface IGoEnvironmentFile {
  /** Variables whose value is a path relative to the repository root, such as `GOMODCACHE`. */
  repositoryPaths: IGoRepositoryPaths;
  /** Variables whose value is a `file://` URL of a path relative to `GOMODCACHE`, such as `GOPROXY`. */
  moduleCacheFileUrls: Readonly<Record<string, string>>;
  /** Variables taken as they are, such as `GOSUMDB`. */
  values: Readonly<Record<string, string>>;
}
