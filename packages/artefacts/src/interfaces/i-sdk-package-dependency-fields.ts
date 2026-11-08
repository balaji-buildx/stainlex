/** How a peer dependency is declared beyond its version: `optional` for one npm does not install. */
export interface ISdkPeerDependencyMeta {
  /** Whether the peer may be missing: `true` for `ws` unless `require_websocket_dependencies`. */
  optional: boolean;
}

/**
 * The dependency fields of a generated SDK's `package.json`, by package name, in the order they are
 * written (F34; D23, MB-6).
 */
export interface ISdkPackageDependencyFields {
  /**
   * The runtime dependencies: `standardwebhooks` for an SDK with a written verified webhook-unwrap
   * method (F17); absent otherwise, since the SDK runs on native `fetch` alone (P4).
   */
  dependencies?: Readonly<Record<string, string>>;
  /** Every devDependency, sorted by name. */
  devDependencies: Readonly<Record<string, string>>;
  /** The peer dependencies: `ws` for an SDK with a websocket method; absent otherwise. */
  peerDependencies?: Readonly<Record<string, string>>;
  /** What marks a peer optional; absent when every peer is required, or there is none. */
  peerDependenciesMeta?: Readonly<Record<string, ISdkPeerDependencyMeta>>;
}
