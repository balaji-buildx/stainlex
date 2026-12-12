import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  deployEnvironmentNameSlot,
  deployEnvironmentParameterIdSlot,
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

  it('leaves an environment name equal to a slot as it is', () => {
    const template = `# ${deployEnvironmentRepeatBegin}
${deployEnvironmentNameSlot}
# ${deployEnvironmentRepeatEnd}
`;
    expect(service.fill(template, [deployVersionSlot], '1.2.3')).toBe(`${deployVersionSlot}
`);
  });

  it('refuses a begin marker with no end marker', () => {
    expect(() =>
      service.fill(
        `# ${deployEnvironmentRepeatBegin}
x
`,
        ['A'],
        '1.2.3',
      ),
    ).toThrow(deployEnvironmentRepeatEnd);
    expect(() =>
      service.fill(
        `# ${deployEnvironmentRepeatBegin}
# ${deployEnvironmentRepeatBegin}
`,
        [],
        '1.2.3',
      ),
    ).toThrow(deployEnvironmentRepeatEnd);
  });

  it('refuses an end marker with no begin marker', () => {
    expect(() =>
      service.fill(
        `# ${deployEnvironmentRepeatEnd}
`,
        [],
        '1.2.3',
      ),
    ).toThrow(deployEnvironmentRepeatBegin);
  });

  it('writes the name without non-alphanumeric characters where the id slot is', () => {
    const template = `# ${deployEnvironmentRepeatBegin}
${deployEnvironmentParameterIdSlot}: ${deployEnvironmentNameSlot}
# ${deployEnvironmentRepeatEnd}
`;
    expect(service.fill(template, ['CARDS_TOKEN', 'a-b.c'], '1.2.3')).toBe(
      'CARDSTOKEN: CARDS_TOKEN\nabc: a-b.c\n',
    );
  });

  it('finds the names that would share one parameter id', () => {
    const template = `# ${deployEnvironmentRepeatBegin}
${deployEnvironmentParameterIdSlot}
# ${deployEnvironmentRepeatEnd}
`;
    expect(service.findParameterIdCollisions(template, ['A_B', 'AB', 'C'])).toEqual([
      ['A_B', 'AB'],
    ]);
    expect(service.findParameterIdCollisions(template, ['A_B', 'C_D'])).toEqual([]);
  });

  it('writes a name that holds slot text as it is, in the id slot and the name slot', () => {
    const template = `# ${deployEnvironmentRepeatBegin}
${deployEnvironmentParameterIdSlot}: ${deployEnvironmentNameSlot}
# ${deployEnvironmentRepeatEnd}
`;
    expect(service.fill(template, [deployEnvironmentParameterIdSlot], '1.2.3')).toBe(
      `ENVIRONMENTPARAMETERID: ${deployEnvironmentParameterIdSlot}
`,
    );
  });

  it('finds a name whose id is empty', () => {
    const template = `# ${deployEnvironmentRepeatBegin}
${deployEnvironmentParameterIdSlot}:
# ${deployEnvironmentRepeatEnd}
`;
    expect(service.findParameterIdCollisions(template, ['__', 'OK'])).toEqual([['__']]);
  });

  it('finds a name whose id the template already uses, read from its Parameters and Resources', () => {
    const template = `Parameters:
  ScheduleState:
    Type: String
  # ${deployEnvironmentRepeatBegin}
  ${deployEnvironmentParameterIdSlot}:
    Type: String
  # ${deployEnvironmentRepeatEnd}
Resources:
  MonitorBucket:
    Type: AWS::S3::Bucket
`;
    expect(
      service.findParameterIdCollisions(template, ['MonitorBucket', 'Monitor_Bucket', 'Other']),
    ).toEqual([['MonitorBucket', 'Monitor_Bucket']]);
    expect(service.findParameterIdCollisions(template, ['ScheduleState', 'OK'])).toEqual([
      ['ScheduleState'],
    ]);
    expect(service.findParameterIdCollisions(template, ['OK'])).toEqual([]);
  });

  it('finds no collision in a template that has no id slot', () => {
    expect(service.findParameterIdCollisions('x\n', ['A_B', 'AB'])).toEqual([]);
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
