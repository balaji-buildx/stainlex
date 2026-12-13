import type {
  IToolchainPackageJson,
  IToolchainPackageLock,
} from '../../action/tools/toolchain-lockfile.mjs';

/** The `engines` field. */
export interface IReleaseEngines {
  readonly node: string;
}

/** The `repository` field. */
export interface IReleaseRepository {
  readonly type: 'git';
  readonly url: string;
}

/** The `bugs` field. */
export interface IReleaseBugs {
  readonly url: string;
}

/** The `publishConfig` field. */
export interface IReleasePublishConfig {
  readonly provenance: boolean;
}

/** The `package.json` the published `@stainlex/cli` carries (release 0.1, R1.6). */
export interface IReleasePackageJson extends IToolchainPackageJson {
  readonly description: string;
  readonly license: string;
  readonly type: 'module';
  readonly bin: Readonly<Record<string, string>>;
  readonly engines: IReleaseEngines;
  readonly repository: IReleaseRepository;
  readonly homepage: string;
  readonly bugs: IReleaseBugs;
  readonly keywords: readonly string[];
  readonly files: readonly string[];
  readonly publishConfig: IReleasePublishConfig;
}

/** What the published package ships beside its bundle. */
export interface IReleaseManifest {
  /** The published `package.json`. */
  readonly packageJson: IReleasePackageJson;
  /** The `npm-shrinkwrap.json`: the tree npm users install, key-sorted for a byte-stable write. */
  readonly shrinkwrap: IToolchainPackageLock;
}

/**
 * Builds the published package's `package.json` and `npm-shrinkwrap.json` from `stainlexVersion` and
 * `pnpm-lock.yaml`, offline and deterministic (release 0.1, R1.6, D-4).
 *
 * @throws Error when `pnpm-lock.yaml` cannot pin a release dependency.
 */
export function buildReleaseManifest(repositoryRoot: string): IReleaseManifest;
