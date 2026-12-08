import { VERSION } from '../version';

/** The operating systems the `X-Stainless-OS` header names. */
type OperatingSystem =
  'MacOS' | 'Linux' | 'Windows' | 'FreeBSD' | 'OpenBSD' | 'iOS' | 'Android' | `Other:${string}` | 'Unknown';

/** The processor architectures the `X-Stainless-Arch` header names. */
type Architecture = 'x32' | 'x64' | 'arm' | 'arm64' | `other:${string}` | 'unknown';

/** The browsers the `X-Stainless-Runtime` header can name, as `browser:<name>`. */
type BrowserName = 'ie' | 'edge' | 'chrome' | 'firefox' | 'safari';

/** The runtimes the `X-Stainless-Runtime` header names. */
type RuntimeName = 'node' | 'deno' | 'edge' | `browser:${BrowserName}` | 'unknown';

/** The platform headers every request carries, unless the SDK was generated without them. */
export type PlatformHeaders = {
  'X-Stainless-Lang': 'js';
  'X-Stainless-Package-Version': string;
  'X-Stainless-OS': OperatingSystem;
  'X-Stainless-Arch': Architecture;
  'X-Stainless-Runtime': RuntimeName;
  'X-Stainless-Runtime-Version': string;
};

/**
 * The parts of the runtime globals the platform is read from. Any may be absent, so none is assumed:
 * Node's `process`, Deno's `Deno`, an edge runtime's `EdgeRuntime` and a browser's `navigator`.
 */
export type PlatformGlobals = {
  process?:
    { platform?: string | undefined; arch?: string | undefined; version?: string | undefined } | undefined;
  Deno?:
    | {
        build?: { os?: string | undefined; arch?: string | undefined } | undefined;
        version?: string | { deno?: string | undefined } | undefined;
      }
    | undefined;
  EdgeRuntime?: string | undefined;
  navigator?: { userAgent?: string | undefined } | undefined;
};

/**
 * A browser's globals, declared here rather than taken from the DOM library or `@types/node`, as AN
 * 0.85.0 declares `navigator` in its own `detect-platform.ts`, so the SDK compiles against any
 * `@types/node` from the Node 20 floor up: Node 20's types declare no global `navigator`. A runtime
 * without them leaves them undefined, which `typeof` reads without throwing.
 */
declare const window: { document?: unknown } | undefined;
declare const navigator: unknown;

/**
 * Whether the SDK runs in a browser-like environment: one with a `window` that holds a `document`,
 * and a `navigator`, read as AN 0.85.0's `isRunningInBrowser` reads them (`internal/detect-platform.ts:5-14`).
 * A `navigator` alone, as Node 21 and later define, or a `window` without a `document`, as Deno 1
 * defines, is not one. The globals are read on every call, never cached.
 */
export const isRunningInBrowser = (): boolean => {
  // Not `window?.document`: an optional chain still throws on an undeclared global, which `typeof` does not.
  if (typeof window === 'undefined') {
    return false;
  }
  return typeof window.document !== 'undefined' && typeof navigator !== 'undefined';
};

/** The operating system each lower-cased Node or Deno platform name stands for. */
const operatingSystems = new Map<string, OperatingSystem>([
  ['darwin', 'MacOS'],
  ['linux', 'Linux'],
  ['win32', 'Windows'],
  ['freebsd', 'FreeBSD'],
  ['openbsd', 'OpenBSD'],
  ['android', 'Android'],
]);

/** The architecture each Node or Deno architecture name stands for. */
const architectures = new Map<string, Architecture>([
  ['x32', 'x32'],
  ['x64', 'x64'],
  ['x86_64', 'x64'],
  ['arm', 'arm'],
  ['arm64', 'arm64'],
  ['aarch64', 'arm64'],
]);

/**
 * How each browser is found in a user agent, first match winning: the legacy Edge and Internet
 * Explorer before Chrome, whose token they also carry, and Chrome before Safari for the same reason.
 * The groups are the major, minor and patch version, each optional.
 */
const browserPatterns: ReadonlyArray<readonly [BrowserName, RegExp]> = [
  ['edge', /\bEdge(?:\/(\d+)(?:\.(\d+))?(?:\.(\d+))?)?/],
  ['ie', /\bMSIE(?: (\d+)(?:\.(\d+))?(?:\.(\d+))?)?/],
  ['ie', /\bTrident\b(?:.*\brv:(\d+)(?:\.(\d+))?(?:\.(\d+))?)?/],
  ['chrome', /\bChrome(?:\/(\d+)(?:\.(\d+))?(?:\.(\d+))?)?/],
  ['firefox', /\bFirefox(?:\/(\d+)(?:\.(\d+))?(?:\.(\d+))?)?/],
  ['safari', /(?:\bVersion\/(\d+)(?:\.(\d+))?(?:\.(\d+))?)?(?:\s+Mobile\S*)?\s+Safari\b/],
];

/**
 * Names an operating system from a Node or Deno platform name, compared lower-cased. A name with
 * `ios` in it is iOS; an unknown name is `Other:<name>`, and an empty one `Unknown`.
 */
export const normalizeOS = (platform: string): OperatingSystem => {
  const name = platform.toLowerCase();
  if (name.includes('ios')) {
    return 'iOS';
  }
  return operatingSystems.get(name) ?? (name === '' ? 'Unknown' : `Other:${name}`);
};

/**
 * Names an architecture from a Node or Deno architecture name. An unknown name is `other:<name>`,
 * and an empty one `unknown`.
 */
export const normalizeArch = (arch: string): Architecture =>
  architectures.get(arch) ?? (arch === '' ? 'unknown' : `other:${arch}`);

/** The headers that name the SDK, the same on every platform. */
const sdkHeaders = (): Pick<PlatformHeaders, 'X-Stainless-Lang' | 'X-Stainless-Package-Version'> => ({
  'X-Stainless-Lang': 'js',
  'X-Stainless-Package-Version': VERSION,
});

/**
 * Reads the browser and its `major.minor.patch` version from a user agent, a missing part being `0`.
 *
 * @returns the runtime and its version, or `undefined` when no known browser matches.
 */
const readBrowser = (
  userAgent: string,
): Pick<PlatformHeaders, 'X-Stainless-Runtime' | 'X-Stainless-Runtime-Version'> | undefined => {
  for (const [browser, pattern] of browserPatterns) {
    const match = pattern.exec(userAgent);
    if (match !== null) {
      const [, major = '0', minor = '0', patch = '0'] = match;
      return {
        'X-Stainless-Runtime': `browser:${browser}`,
        'X-Stainless-Runtime-Version': `${major}.${minor}.${patch}`,
      };
    }
  }
  return undefined;
};

/** The headers of a runtime whose OS and architecture cannot be read. */
const unreadablePlatform = (
  runtime: Pick<PlatformHeaders, 'X-Stainless-Runtime' | 'X-Stainless-Runtime-Version'>,
  arch: Architecture = 'unknown',
): PlatformHeaders => ({
  ...sdkHeaders(),
  'X-Stainless-OS': 'Unknown',
  'X-Stainless-Arch': arch,
  ...runtime,
});

/**
 * Reads the platform headers from the runtime globals given: Deno, an edge runtime, Node, then a
 * browser, the first one present winning. A runtime it does not know sends `Unknown` and `unknown`.
 *
 * @param globals - the runtime globals; `globalThis` in the SDK.
 */
export const detectPlatformHeaders = (globals: PlatformGlobals): PlatformHeaders => {
  const { Deno, EdgeRuntime, process, navigator } = globals;
  if (Deno?.build !== undefined) {
    const { version } = Deno;
    return {
      ...sdkHeaders(),
      'X-Stainless-OS': normalizeOS(Deno.build.os ?? ''),
      'X-Stainless-Arch': normalizeArch(Deno.build.arch ?? ''),
      'X-Stainless-Runtime': 'deno',
      'X-Stainless-Runtime-Version': typeof version === 'string' ? version : (version?.deno ?? 'unknown'),
    };
  }
  if (EdgeRuntime !== undefined) {
    return unreadablePlatform(
      { 'X-Stainless-Runtime': 'edge', 'X-Stainless-Runtime-Version': process?.version ?? 'unknown' },
      `other:${EdgeRuntime}`,
    );
  }
  // Node's `process` is told from a look-alike object by its own string tag.
  if (Object.prototype.toString.call(process ?? 0) === '[object process]') {
    return {
      ...sdkHeaders(),
      'X-Stainless-OS': normalizeOS(process?.platform ?? ''),
      'X-Stainless-Arch': normalizeArch(process?.arch ?? ''),
      'X-Stainless-Runtime': 'node',
      'X-Stainless-Runtime-Version': process?.version ?? 'unknown',
    };
  }
  const browser = navigator?.userAgent === undefined ? undefined : readBrowser(navigator.userAgent);
  return unreadablePlatform(
    browser ?? { 'X-Stainless-Runtime': 'unknown', 'X-Stainless-Runtime-Version': 'unknown' },
  );
};

/** The platform headers of this runtime, read on first use. */
let platformHeaders: PlatformHeaders | undefined;

/**
 * Returns the platform headers of the runtime the SDK runs in. They are read once, on the first
 * request, and the same object is returned after that.
 */
export const getPlatformHeaders = (): PlatformHeaders => {
  const globals: PlatformGlobals = globalThis;
  platformHeaders ??= detectPlatformHeaders(globals);
  return platformHeaders;
};
