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

/** The driver program the compile writes into `build/`, with Windows' extension there. */
export const goDriverBinaryName = process.platform === 'win32' ? 'driver.exe' : 'driver';

/**
 * The seeded module proxy, relative to the repository root: the download cache of the module cache
 * `pnpm seed:go` fills (`tools/seed-go-modules.mjs`, `planGoSeed`: `.cache/gomod`, whose
 * `cache/download` is the offline `GOPROXY`).
 */
export const goModuleProxyPath = '.cache/gomod/cache/download';
