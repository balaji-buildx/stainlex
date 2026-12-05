import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  detectPlatformHeaders,
  getPlatformHeaders,
  isRunningInBrowser,
  normalizeArch,
  normalizeOS,
} from './detect-platform';
import { VERSION } from '../version';

/** A Chrome user agent on Windows, as a browser sends it. */
const chromeUserAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.71 Safari/537.36';

/** A Safari user agent on macOS. */
const safariUserAgent =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';

describe('platform vocabularies (F18 contract 9, AN-M2a row 8)', () => {
  it('win32 is Windows, and aarch64 is arm64', () => {
    expect(normalizeOS('win32')).toBe('Windows');
    expect(normalizeArch('aarch64')).toBe('arm64');
  });

  it.each([
    ['darwin', 'MacOS'],
    ['linux', 'Linux'],
    ['freebsd', 'FreeBSD'],
    ['openbsd', 'OpenBSD'],
    ['android', 'Android'],
    ['ios', 'iOS'],
    ['Linux', 'Linux'],
    ['sunos', 'Other:sunos'],
    ['', 'Unknown'],
    ['constructor', 'Other:constructor'],
  ])('the OS %j is %j', (os, expected) => {
    expect(normalizeOS(os)).toBe(expected);
  });

  it.each([
    ['x32', 'x32'],
    ['x64', 'x64'],
    ['x86_64', 'x64'],
    ['arm', 'arm'],
    ['arm64', 'arm64'],
    ['riscv64', 'other:riscv64'],
    ['', 'unknown'],
    ['toString', 'other:toString'],
  ])('the arch %j is %j', (arch, expected) => {
    expect(normalizeArch(arch)).toBe(expected);
  });
});

describe('platform headers (F18 contract 9)', () => {
  it('Node on linux x64 v20.11.0', () => {
    // Node's `process` carries the string tag `process`.
    const process = { [Symbol.toStringTag]: 'process', platform: 'linux', arch: 'x64', version: 'v20.11.0' };

    expect(detectPlatformHeaders({ process })).toEqual({
      'X-Stainless-Lang': 'js',
      'X-Stainless-Package-Version': VERSION,
      'X-Stainless-OS': 'Linux',
      'X-Stainless-Arch': 'x64',
      'X-Stainless-Runtime': 'node',
      'X-Stainless-Runtime-Version': 'v20.11.0',
    });
  });

  it('Deno on darwin aarch64 reads its version from Deno.version.deno', () => {
    const Deno = { build: { os: 'darwin', arch: 'aarch64' }, version: { deno: '1.40.0' } };

    expect(detectPlatformHeaders({ Deno })).toMatchObject({
      'X-Stainless-OS': 'MacOS',
      'X-Stainless-Arch': 'arm64',
      'X-Stainless-Runtime': 'deno',
      'X-Stainless-Runtime-Version': '1.40.0',
    });
  });

  it('an edge runtime is OS Unknown and arch other:<runtime>', () => {
    expect(detectPlatformHeaders({ EdgeRuntime: 'vercel' })).toMatchObject({
      'X-Stainless-OS': 'Unknown',
      'X-Stainless-Arch': 'other:vercel',
      'X-Stainless-Runtime': 'edge',
      'X-Stainless-Runtime-Version': 'unknown',
    });
  });

  it('a browser is browser:<name> with its version, and an OS and arch it cannot read', () => {
    expect(detectPlatformHeaders({ navigator: { userAgent: chromeUserAgent } })).toMatchObject({
      'X-Stainless-OS': 'Unknown',
      'X-Stainless-Arch': 'unknown',
      'X-Stainless-Runtime': 'browser:chrome',
      'X-Stainless-Runtime-Version': '120.0.6099',
    });
    expect(detectPlatformHeaders({ navigator: { userAgent: safariUserAgent } })).toMatchObject({
      'X-Stainless-Runtime': 'browser:safari',
      'X-Stainless-Runtime-Version': '17.2.0',
    });
  });

  it('an object named process without the Node string tag is not Node', () => {
    expect(detectPlatformHeaders({ process: { platform: 'linux' } })['X-Stainless-Runtime']).toBe('unknown');
  });

  it('nothing it knows is unknown', () => {
    expect(detectPlatformHeaders({})).toEqual({
      'X-Stainless-Lang': 'js',
      'X-Stainless-Package-Version': VERSION,
      'X-Stainless-OS': 'Unknown',
      'X-Stainless-Arch': 'unknown',
      'X-Stainless-Runtime': 'unknown',
      'X-Stainless-Runtime-Version': 'unknown',
    });
  });

  it('getPlatformHeaders reads this runtime once: node, and the same object on every call', () => {
    const headers = getPlatformHeaders();

    expect(headers['X-Stainless-Runtime']).toBe('node');
    expect(headers['X-Stainless-Runtime-Version']).toBe(process.version);
    expect(getPlatformHeaders()).toBe(headers);
  });
});

describe('isRunningInBrowser (F21 acceptance 6, M2c task 117)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a window with a document, beside a navigator, is browser-like', () => {
    vi.stubGlobal('window', { document: {} });
    vi.stubGlobal('navigator', { userAgent: chromeUserAgent });

    expect(isRunningInBrowser()).toBe(true);
  });

  it("Node 21+'s global navigator alone is not browser-like", () => {
    vi.stubGlobal('navigator', { userAgent: 'Node.js/22' });

    expect(isRunningInBrowser()).toBe(false);
  });

  it("a window without a document, as Deno 1's, is not browser-like", () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { userAgent: 'Deno/1.46.0' });

    expect(isRunningInBrowser()).toBe(false);
  });

  it('a window with a document but no navigator is not browser-like', () => {
    vi.stubGlobal('window', { document: {} });
    vi.stubGlobal('navigator', undefined);

    expect(isRunningInBrowser()).toBe(false);
  });

  it('this runtime, Node, is not browser-like, and the globals are read on every call', () => {
    expect(isRunningInBrowser()).toBe(false);
    vi.stubGlobal('window', { document: {} });

    expect(isRunningInBrowser()).toBe(Reflect.has(globalThis, 'navigator'));
  });
});
