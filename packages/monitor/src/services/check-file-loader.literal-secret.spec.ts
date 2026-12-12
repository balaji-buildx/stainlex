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

  it('stays quiet on a JIRA propertyKey, a camel-case path segment and a URL value', () => {
    const directory = writeMonitorDirectory({
      'benign.monitor.yml': [
        'name: benign',
        'steps:',
        '  - request:',
        '      method: POST',
        '      url: "https://rapidapi.example/connect/JIRA/moveScreenFieldByNeighbours"',
        '      json:',
        '        propertyKey: comment-prop',
        '        fieldKey: description',
        '        image: "https://logo.example.test/jira.atlassian.com?s=128"',
        '',
      ].join('\n'),
    });

    expect(loader.load(directory).diagnostics).toEqual([]);
  });
});
