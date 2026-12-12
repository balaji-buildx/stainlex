import { describe, expect, it } from 'vitest';

import { buildCheckFileLoader, writeMonitorDirectory } from './check-file-loader.spec-support.js';

const loader = buildCheckFileLoader();

/**
 * `Monitor/LiteralSecret` on hand-written check files is at least as strong as at 96e393b7 (import hardening fix round
 * 3, review C1): the four probe shapes the review found written verbatim, and the benign values that stay quiet.
 */
describe('CheckFileLoaderService, literal secrets (fix round 3)', () => {
  it('warns on a hex functions key, a hex ?key=, a password with symbols and a hex merchantKey', () => {
    const directory = writeMonitorDirectory({
      'probe.monitor.yml': [
        'name: probe',
        'steps:',
        '  - request:',
        '      method: POST',
        '      url: "https://maps.example.test/geo?key=9f86d081884c7d659a2feaa0c55ad016"',
        '      headers:',
        '        x-functions-key: 9f86d081884c7d659a2feaa0c55ad015',
        '      json:',
        '        pwd: "S3cr3t!Passw0rd#2024xyz"',
        '        merchantKey: a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
        '',
      ].join('\n'),
    });

    const warned = loader
      .load(directory)
      .diagnostics.filter(({ code }) => code === 'Monitor/LiteralSecret')
      .map(({ location }) => location.config?.keyPath);

    expect(warned.sort()).toEqual(
      [
        'steps[0].request.headers.x-functions-key',
        'steps[0].request.json.merchantKey',
        'steps[0].request.json.pwd',
        'steps[0].request.url',
      ].sort(),
    );
  });

  it('warns on every key-named value, even short and digit-free (fix round 4), and stays quiet on a camel-case path and a URL', () => {
    const directory = writeMonitorDirectory({
      'benign.monitor.yml': [
        'name: benign',
        'steps:',
        '  - request:',
        '      method: POST',
        '      url: "https://rapidapi.example/connect/JIRA/moveScreenFieldByNeighbours"',
        '      json:',
        '        merchantKey: abcdefgh',
        '        image: "https://logo.example.test/jira.atlassian.com?s=128"',
        '',
      ].join('\n'),
    });

    const warned = loader
      .load(directory)
      .diagnostics.map(({ code, location }) => `${code} ${location.config?.keyPath ?? ''}`);
    expect(warned).toEqual(['Monitor/LiteralSecret steps[0].request.json.merchantKey']);
  });

  it('warns on a short value under pwd, passwd, passphrase and credential (fix round 5)', () => {
    const directory = writeMonitorDirectory({
      'short.monitor.yml': [
        'name: short',
        'steps:',
        '  - request:',
        '      method: POST',
        '      url: "https://api.example.test/login"',
        '      json:',
        '        pwdShort: pwdq0004',
        '        passwd: hunter2',
        '        passphrase: open sesame',
        '        credential: c1',
        '',
      ].join('\n'),
    });

    const warned = loader
      .load(directory)
      .diagnostics.filter(({ code }) => code === 'Monitor/LiteralSecret')
      .map(({ location }) => location.config?.keyPath);
    expect(warned.sort()).toEqual(
      [
        'steps[0].request.json.credential',
        'steps[0].request.json.passphrase',
        'steps[0].request.json.passwd',
        'steps[0].request.json.pwdShort',
      ].sort(),
    );
  });
});
