import type { ISpecCheckOptions } from './spec-check-options.spec-support.js';

/**
 * Writes a check file for a runner spec: one `GET`, asserting the status, with an optional Slack route and script.
 *
 * @param options - the check's name and what it holds beyond it.
 * @returns the check file's YAML text.
 */
export function buildSpecCheckFile(options: ISpecCheckOptions): string {
  return [
    `name: ${options.name}`,
    'schedule: { every: 1h }',
    ...(options.isRouted === true ? ['slack: { webhook: "{{env.SLACK_HOOK}}" }'] : []),
    'steps:',
    '  - request:',
    '      method: GET',
    options.path === undefined
      ? `      url: ${options.url ?? 'https://example.test/ok'}`
      : `      path: ${options.path}`,
    ...(options.script === undefined ? [] : ['    scripts:', `      before: "${options.script}"`]),
    '    assert:',
    '      - source: status',
    '        is: equals',
    `        value: ${String(options.status ?? 200)}`,
    '',
  ].join('\n');
}
