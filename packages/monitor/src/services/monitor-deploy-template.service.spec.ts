import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  deployEnvironmentNameSlot,
  deployEnvironmentRepeatBegin,
  deployEnvironmentRepeatEnd,
  deployVersionSlot,
} from '../constants/monitor-workflow.constant.js';
import { MonitorDeployTemplateService } from './monitor-deploy-template.service.js';

const service = new MonitorDeployTemplateService();

describe('MonitorDeployTemplateService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('repeats the marked lines once per environment name, in the order given', () => {
    const template = [
      'Parameters:',
      `  # ${deployEnvironmentRepeatBegin}`,
      `  ${deployEnvironmentNameSlot}:`,
      '    NoEcho: true',
      `  # ${deployEnvironmentRepeatEnd}`,
      'Resources: {}',
      '',
    ].join('\n');
    expect(service.fill(template, ['ALPHA', 'BETA'], '1.2.3')).toBe(
      'Parameters:\n  ALPHA:\n    NoEcho: true\n  BETA:\n    NoEcho: true\nResources: {}\n',
    );
  });

  it('drops the marked lines when no check reads an environment name', () => {
    const template = `a\n# ${deployEnvironmentRepeatBegin}\n${deployEnvironmentNameSlot}\n# ${deployEnvironmentRepeatEnd}\nb\n`;
    expect(service.fill(template, [], '1.2.3')).toBe('a\nb\n');
  });

  it('fills the version slot everywhere and normalises CRLF to LF', () => {
    const template = `v ${deployVersionSlot}\r\nagain ${deployVersionSlot}\r\n`;
    expect(service.fill(template, [], '1.2.3')).toBe('v 1.2.3\nagain 1.2.3\n');
  });

  it('leaves an empty template empty', () => {
    expect(service.fill('', ['A'], '1.2.3')).toBe('');
  });

  it('writes the names and never a value', () => {
    const name = 'STAINLEX_TEST_SECRET_NAME';
    vi.stubEnv(name, 'sekret-value-123');
    const text = service.fill(
      `# ${deployEnvironmentRepeatBegin}
${deployEnvironmentNameSlot}
# ${deployEnvironmentRepeatEnd}
`,
      [name],
      '1.2.3',
    );
    expect(text).toBe(`${name}
`);
    expect(text).not.toContain('sekret-value-123');
  });
});
