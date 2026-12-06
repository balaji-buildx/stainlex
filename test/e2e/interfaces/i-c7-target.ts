import type { ReleaseExtraFile } from '../../../packages/release/src/interfaces/i-release-extra-file.js';

/** The name and version of a package, as released or as a registry fake holds it. */
export interface IC7Package {
  readonly name: string;
  readonly version: string;
}

/** The released package and what the registry fake received from its publish step. */
export interface IC7Publication {
  /** Read from the released tree's own files. */
  readonly released: IC7Package;
  /** Read from the registry fake. */
  readonly published: IC7Package;
}

/** Where the publish step finds the release (M6 task 597). */
export interface IC7PublishRequest {
  /** The SDK repository's files at the release commit, without `.git`. */
  readonly releasedTree: string;
  /** The version the release PR chose. */
  readonly version: string;
  /** The release tag. */
  readonly tag: string;
  /** The scenario's scratch directory. */
  readonly root: string;
}

/**
 * What differs between the targets in the success criterion 7 flow: how the API repository names
 * the target, how the SDK repository releases, and how its registry fake is published to.
 */
export interface IC7Target {
  /** The target's name in `stainless.yml`; its SDK is built to `out/<target>`. */
  readonly target: string;
  /** The target's `stainless.yml` value, with its `production_repo` and publishing. */
  readonly targetConfig: string;
  /** The release-please `release-type`. */
  readonly releaseType: string;
  /** The files the release PR bumps (release-please `extra-files`): a JSON or TOML entry, or a marker file. */
  readonly extraFiles: readonly ReleaseExtraFile[];
  /** Publishes the released tree to the target's registry fake. */
  publish(request: IC7PublishRequest): Promise<IC7Publication>;
}
