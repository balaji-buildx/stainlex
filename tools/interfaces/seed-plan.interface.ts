/** One command of the seed: what runs, with which arguments, and where. */
export interface ISeedCommand {
  /** The executable. */
  readonly command: string;
  /** Its arguments. */
  readonly args: string[];
  /** The directory it runs in. */
  readonly cwd: string;
  /** Environment variables added to the calling process's. */
  readonly env?: ISeedEnvironment;
}

/** What `tools/seed-sdk-store.mjs` will do, decided without running anything. */
export interface ISeedPlan {
  /** The `readme` fixture, which is copied before it is built. */
  readonly fixtureDirectory: string;
  /** Where the build writes the generated SDK, inside the fixture copy. */
  readonly generatedOutputPath: string;
  /** A copy of the generated SDK outside the repository, where the install runs. */
  readonly sdkPath: string;
  /** Builds the fixture with the built CLI. */
  readonly buildCommand: ISeedCommand;
  /** Installs the SDK's dependencies with its own bootstrap, online. */
  readonly installCommand: ISeedCommand;
}

/** Environment variables a seed command adds to the calling process's: name to value. */
export type ISeedEnvironment = Readonly<Record<string, string>>;

/** `tools/seeds/python-environment.json`: the uv variables that pin installs to the seeded interpreters. */
export interface IPythonEnvironmentFile {
  /** Variables whose value is a path relative to the repository root, such as `UV_PYTHON_INSTALL_DIR`. */
  readonly repositoryPaths: ISeedEnvironment;
  /** Variables taken as they are, such as `UV_PYTHON_PREFERENCE`. */
  readonly values: ISeedEnvironment;
}

/** The Go environment file's repository paths: `GOMODCACHE`, which the other Go paths are relative to, and any others. */
export interface IGoRepositoryPaths extends ISeedEnvironment {
  /** The repo-local module cache, relative to the repository root. */
  readonly GOMODCACHE: string;
}

/** `tools/seeds/go-environment.json`: the offline Go build's variables. */
export interface IGoEnvironmentFile {
  /** Variables whose value is a path relative to the repository root, such as `GOMODCACHE`. */
  readonly repositoryPaths: IGoRepositoryPaths;
  /** Variables whose value is a `file://` URL of a path relative to `GOMODCACHE`, `GOPROXY`. */
  readonly moduleCacheFileUrls: ISeedEnvironment;
  /** Variables taken as they are, such as `GOSUMDB`. */
  readonly values: ISeedEnvironment;
}

/** A parsed pin list and the cache key it hashes to. */
export interface ISeedPins {
  /** The pins, in file order. */
  readonly pins: string[];
  /** The SHA-256 of the sorted pins. */
  readonly cacheKey: string;
}

/** The machine a platform-specific seed runs on; the Node `process` values. */
export interface ISeedHost {
  /** The operating system, such as `win32` or `linux`. */
  readonly platform: string;
  /** The CPU architecture, such as `x64` or `arm64`. */
  readonly arch: string;
}

/** A file the seed writes before it runs its commands. */
export interface ISeedFile {
  /** Where it is written. */
  readonly path: string;
  /** What it holds. */
  readonly content: string;
}

/** One uv-managed Python the wheelhouse is seeded for. */
export interface IPythonInterpreter {
  /** The version uv installs and finds, such as `3.14`. */
  readonly version: string;
  /** The CPython ABI tag its compiled wheels carry, such as `cp314`. */
  readonly abiTag: string;
}

/** What `tools/seed-python-wheelhouse.mjs` will do, decided without running anything. */
export interface IPythonSeedPlan {
  /** The wheelhouse, `.cache/wheelhouse/`. */
  readonly wheelhouseDirectory: string;
  /** The repo-local `UV_PYTHON_INSTALL_DIR`, `.cache/uv-python/`. */
  readonly interpreterDirectory: string;
  /** The Pythons installed and downloaded for, lowest first. */
  readonly interpreters: readonly IPythonInterpreter[];
  /** The hash of the pins and the seed target; both caches are current when their markers hold it. */
  readonly cacheKey: string;
  /** One single-pin requirements file per pin, written before the downloads. */
  readonly requirementFiles: readonly ISeedFile[];
  /** Installs every interpreter into `interpreterDirectory`, online. */
  readonly interpreterInstallCommand: ISeedCommand;
  /** One hash-checked pip download per pin and interpreter, online. */
  readonly downloadCommands: readonly ISeedCommand[];
  /** The flags every offline `uv pip install` adds: wheelhouse only, hashes required. */
  readonly installFlags: readonly string[];
}

/** What `tools/seed-go-modules.mjs` will do, decided without running anything. */
export interface IGoSeedPlan {
  /** The repo-local `GOMODCACHE`, `.cache/gomod/`. */
  readonly moduleCacheDirectory: string;
  /** The hash of the pin list; the cache is current when its marker holds this. */
  readonly cacheKey: string;
  /** The `golang.org/toolchain@v0.0.1-go<version>.<os>-<arch>` pins seeded for this machine. */
  readonly toolchainModules: readonly string[];
  /** The hash of `toolchainModules`; they are current when the toolchain marker holds this. */
  readonly toolchainCacheKey: string;
  /** The `go.mod` of the scratch module the seed downloads. */
  readonly scratchGoMod: string;
  /** The environment of the online `go mod download`. */
  readonly downloadEnv: ISeedEnvironment;
  /** The environment of every offline Go command: the file-URL proxy, no sumdb, `-mod=mod`. */
  readonly offlineEnv: ISeedEnvironment;
}

/** What `tools/seed-pyright.mjs` will do, decided without running anything. */
export interface IPyrightSeedPlan {
  /** The cache, `.cache/pyright/`, which npm installs into. */
  readonly cacheDirectory: string;
  /** The hash of the pin list; the cache is current when its marker holds this. */
  readonly cacheKey: string;
  /** The pinned version, such as `1.1.399`, which `pyright --version` reports. */
  readonly version: string;
  /** The seeded pyright's entry point, `node_modules/pyright/index.js`, a Node script. */
  readonly entryPath: string;
  /** The one online `npm install` of the pinned package, run in the cache. */
  readonly installCommand: ISeedCommand;
}
