import { describe, expect, it } from 'vitest';

import { ImportConversion } from '../enums/import-conversion.enum.js';
import type { IMappedValue } from '../interfaces/i-mapped-value.js';
import type { IMonitorStepScriptsConfig } from '../interfaces/i-monitor-step-scripts-config.js';
import type { IRunscopeEnvironment } from '../interfaces/i-runscope-environment.js';
import { ImportItemBuilderService } from './import-item-builder.service.js';
import { RunscopeScriptMapperService } from './runscope-script-mapper.service.js';
import { stepSite } from './runscope-mapper.spec-support.js';

const mapper = new RunscopeScriptMapperService(new ImportItemBuilderService());
const afterScript = (value: string): IMappedValue<IMonitorStepScriptsConfig> =>
  mapper.mapStepScripts({ step_type: 'request', scripts: [{ value }] }, stepSite);

describe('RunscopeScriptMapperService (mapping page section 6)', () => {
  it('copies a post-response script verbatim, exact with no action', () => {
    const text =
      "const body = JSON.parse(response.body);\nvariables.set('id', body.id);\nlog(_.keys(body));";
    const mapped = afterScript(text);
    expect(mapped.value).toEqual({ after: text });
    expect(mapped.items).toHaveLength(1);
    expect(mapped.items[0]).toMatchObject({
      conversion: ImportConversion.exact,
      action: null,
      sourcePath: '/steps/0/scripts/0/value',
    });
  });

  it('copies a before script into before', () => {
    const mapped = mapper.mapStepScripts(
      { step_type: 'request', before_scripts: ['variables.set("a", moment().format())'] },
      stepSite,
    );
    expect(mapped.value).toEqual({ before: 'variables.set("a", moment().format())' });
    expect(mapped.items[0]?.sourcePath).toBe('/steps/0/before_scripts/0');
  });

  it('reads a plain-string script as the script text, at the entry itself', () => {
    const mapped = mapper.mapStepScripts(
      { step_type: 'request', scripts: ['log(2)'], before_scripts: [{ value: 'log(1)' }] },
      stepSite,
    );
    expect(mapped.value).toEqual({ before: 'log(1)', after: 'log(2)' });
    expect(mapped.items.map((item) => item.sourcePath)).toEqual([
      '/steps/0/before_scripts/0/value',
      '/steps/0/scripts/0',
    ]);
  });

  it('yields two items for a step with both kinds of script', () => {
    const mapped = mapper.mapStepScripts(
      { step_type: 'request', before_scripts: ['log(1)'], scripts: [{ value: 'log(2)' }] },
      stepSite,
    );
    expect(mapped.items).toHaveLength(2);
    expect(mapped.value).toEqual({ before: 'log(1)', after: 'log(2)' });
  });

  it('returns no scripts and no items for a step without scripts', () => {
    expect(mapper.mapStepScripts({ step_type: 'request' }, stepSite)).toEqual({
      value: null,
      items: [],
    });
  });

  it('wraps several scripts in blocks so declarations do not collide', () => {
    const mapped = mapper.mapStepScripts(
      { step_type: 'request', scripts: [{ value: 'const a = 1;' }, { value: 'const a = 2;' }] },
      stepSite,
    );
    expect(mapped.value).toEqual({ after: '{\nconst a = 1;\n}\n{\nconst a = 2;\n}' });
    expect(mapped.items).toHaveLength(2);
  });

  it('marks a script using chai-fuzzy manual', () => {
    const mapped = afterScript('expect(response.body).to.be.like({ a: 1 });');
    expect(mapped.value).toBeNull();
    expect(mapped.items[0]?.conversion).toBe(ImportConversion.manual);
    expect(mapped.items[0]?.reason).toContain('"expect"');
    expect(mapped.items[0]?.action).not.toBeNull();
  });

  it.each(['get_secret("k")', 'runscope_bucket', 'console.log(1)', 'encode_base64("a")'])(
    'marks %s manual',
    (text) => {
      expect(afterScript(text).items[0]?.conversion).toBe(ImportConversion.manual);
    },
  );

  it('does not treat locals, parameters, properties or built-ins as free globals', () => {
    const text = [
      'function pick({ id, tags: [first] }, ...rest) { return [id, first, rest]; }',
      'const out = { console: 1, shorthand: Math.max(1, 2) };',
      'try { pick(out); } catch (error) { log(error.message); }',
      'outer: for (const key of Object.keys(out)) { if (key) break outer; }',
    ].join('\n');
    const mapped = afterScript(text);
    expect(mapped.items[0]?.conversion).toBe(ImportConversion.exact);
  });

  it('marks a script that is not valid JavaScript manual', () => {
    const mapped = afterScript('var = ;');
    expect(mapped.items[0]?.conversion).toBe(ImportConversion.manual);
    expect(mapped.value).toBeNull();
  });

  it('writes nothing when one of two scripts is manual, and reports both', () => {
    const mapped = mapper.mapStepScripts(
      { step_type: 'request', scripts: [{ value: 'log(1)' }, { value: 'get_secret("k")' }] },
      stepSite,
    );
    expect(mapped.value).toBeNull();
    expect(mapped.items.map((item) => item.conversion)).toEqual([
      ImportConversion.exact,
      ImportConversion.manual,
    ]);
  });

  it('marks script_library manual', () => {
    const environment: IRunscopeEnvironment = { initial_variables: {}, script_library: ['lib.js'] };
    const mapped = mapper.mapEnvironmentScripts(environment, {
      testName: 'checkout',
      stepIndex: null,
      sourcePath: '/environments/0',
    });
    expect(mapped.value).toBeNull();
    expect(mapped.items).toHaveLength(1);
    expect(mapped.items[0]).toMatchObject({
      conversion: ImportConversion.manual,
      sourcePath: '/environments/0/script_library',
    });
  });

  it('maps environment scripts with changes and the ordering as an action', () => {
    const environment: IRunscopeEnvironment = {
      initial_variables: {},
      script: 'log(1)',
      pre_request_scripts: ['log(2)'],
      post_response_scripts: ['log(3)'],
    };
    const mapped = mapper.mapEnvironmentScripts(environment, {
      testName: 'checkout',
      stepIndex: null,
      sourcePath: '/environments/0',
    });
    expect(mapped.value).toEqual({ before: '{\nlog(1)\n}\n{\nlog(2)\n}', after: 'log(3)' });
    expect(mapped.items.map((item) => item.sourcePath)).toEqual([
      '/environments/0/script',
      '/environments/0/pre_request_scripts/0',
      '/environments/0/post_response_scripts/0',
    ]);
    expect(
      mapped.items.every(
        (item) => item.conversion === ImportConversion.withChanges && item.action !== null,
      ),
    ).toBe(true);
  });
});
