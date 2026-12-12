import { afterEach, describe, expect, it, vi } from 'vitest';

import { EnvService } from './env.service.js';

describe('EnvService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('the isolated environment keeps PATH and SYSTEMROOT and drops HTTP_PROXY, HTTPS_PROXY, NO_PROXY and NODE_OPTIONS', () => {
    vi.stubEnv('PATH', '/usr/bin');
    vi.stubEnv('SYSTEMROOT', 'C:\\Windows');
    vi.stubEnv('HTTP_PROXY', 'http://proxy.invalid:8080');
    vi.stubEnv('HTTPS_PROXY', 'http://proxy.invalid:8443');
    vi.stubEnv('NO_PROXY', 'localhost');
    vi.stubEnv('NODE_OPTIONS', '--require ./hook.js');

    const environment = new EnvService().resolveIsolatedEnvironment({ ACME_API_KEY: 'k' });

    const upperCaseKeys = Object.keys(environment).map((key) => key.toUpperCase());
    expect(upperCaseKeys).toContain('PATH');
    expect(upperCaseKeys).toContain('SYSTEMROOT');
    expect(upperCaseKeys).not.toContain('HTTP_PROXY');
    expect(upperCaseKeys).not.toContain('HTTPS_PROXY');
    expect(upperCaseKeys).not.toContain('NO_PROXY');
    expect(upperCaseKeys).not.toContain('NODE_OPTIONS');
    expect(
      upperCaseKeys.filter((key) => !['PATH', 'SYSTEMROOT', 'TEMP', 'TMP'].includes(key)),
    ).toEqual(['ACME_API_KEY']);
    expect(environment.ACME_API_KEY).toBe('k');
  });

  it('the process environment is a copy, so a change to it never reaches the process', () => {
    vi.stubEnv('ACME_INPUT', 'value');

    const environment = new EnvService().resolveProcessEnvironment();
    environment.ACME_INPUT = 'changed';

    expect(new EnvService().resolveProcessEnvironment().ACME_INPUT).toBe('value');
  });

  it('a variable of the request wins over a kept one of the same name', () => {
    vi.stubEnv('TEMP', '/tmp/parent');

    const environment = new EnvService().resolveIsolatedEnvironment({ TEMP: '/tmp/child' });

    expect(environment.TEMP).toBe('/tmp/child');
  });

  it('a request variable replaces a kept one spelled in another case, so one spelling reaches the child', () => {
    vi.stubEnv('PATH', '/parent/bin');

    const environment = new EnvService().resolveIsolatedEnvironment({ Path: '/child/bin' });

    const pathEntries = Object.entries(environment).filter(([key]) => key.toUpperCase() === 'PATH');
    expect(pathEntries).toEqual([['Path', '/child/bin']]);
  });

  it('defaults STAINLEX_DENO_DIR to .cache/deno-dir', () => {
    vi.stubEnv('STAINLEX_DENO_DIR', '');
    expect(new EnvService().resolveDenoDirectory()).toBe('.cache/deno-dir');

    vi.stubEnv('STAINLEX_DENO_DIR', '/custom/deno');
    expect(new EnvService().resolveDenoDirectory()).toBe('/custom/deno');
  });

  it('defaults PORT to 8080 and reads a valid one', () => {
    vi.stubEnv('PORT', '');
    expect(new EnvService().resolvePort()).toBe(8080);
    vi.stubEnv('PORT', 'abc');
    expect(new EnvService().resolvePort()).toBe(8080);
    vi.stubEnv('PORT', '9090');
    expect(new EnvService().resolvePort()).toBe(9090);
  });

  it('reads STAINLEX_MONITOR_ENVIRONMENT, and null when it is unset or empty', () => {
    vi.stubEnv('STAINLEX_MONITOR_ENVIRONMENT', '');
    expect(new EnvService().resolveMonitorEnvironmentName()).toBeNull();
    vi.stubEnv('STAINLEX_MONITOR_ENVIRONMENT', 'production');
    expect(new EnvService().resolveMonitorEnvironmentName()).toBe('production');
  });
});
