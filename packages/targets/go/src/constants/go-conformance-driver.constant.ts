import type { IConformanceBuildVariant } from '@stainlex/writer-kit';

/**
 * The Go driver's build variants (M5 design §3.0.4): every fixture is built on the v1 surface, the
 * default, and on v2, which `enable_v2` selects (task 444).
 */
export const goConformanceBuildVariants: readonly IConformanceBuildVariant[] = [
  { name: 'v1', targetOptions: {} },
  { name: 'v2', targetOptions: { enable_v2: true } },
];

/**
 * The folder under the fixture root that the Go SDK is written to, which the driver module replaces
 * the SDK with (`IConformanceDriver.sdkDirectoryName`). Unconfirmed name.
 */
export const goSdkDirectoryName = 'sdk-go';

/** The driver's own module path; it never ships, so it names no SDK. */
export const goDriverModulePath = 'stainlex.invalid/conformance';

/**
 * The module path a conformance fixture's SDK gets when the fixture names none: this prefix and the
 * fixture's name. The `.invalid` host (RFC 2606) never resolves, so it names no real host, and the
 * path differs from {@link goDriverModulePath}, which replaces it.
 */
export const goFixtureModulePathPrefix = 'stainlex.invalid/fixtures/';

/** The driver program the compile writes into `build/`, with Windows' extension there. */
export const goDriverBinaryName = process.platform === 'win32' ? 'driver.exe' : 'driver';

/**
 * The offline Go build's variables, relative to the repository root (`IGoEnvironmentFile`); the Go
 * seed reads the same file.
 */
export const goEnvironmentFilePath = 'tools/seeds/go-environment.json';

/**
 * The Go toolchain the driver compiles on when none is given: `local`, the `go` on `PATH`, which
 * never fetches a toolchain. A `check:matrix` cell names another (`GOTOOLCHAIN=go1.22.12`), which
 * the composition root passes in.
 */
export const defaultGoToolchain = 'local';
