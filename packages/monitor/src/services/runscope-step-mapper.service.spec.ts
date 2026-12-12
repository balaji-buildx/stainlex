import { describe, expect, it } from 'vitest';

import { runscopeConfirmNameAction } from '../constants/runscope-environment-names.constant.js';
import { ImportConversion } from '../enums/import-conversion.enum.js';
import type { IMappedValue } from '../interfaces/i-mapped-value.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IRunscopeStep } from '../interfaces/i-runscope-step.js';
import { stepMapper, stepSite } from './runscope-mapper.spec-support.js';

const request: IRunscopeStep = { step_type: 'request', method: 'GET', url: '{{baseUrl}}/health' };
const map = (step: IRunscopeStep): IMappedValue<IMonitorStepConfig> =>
  stepMapper.mapStep(step, stepSite, new Map());
const conversions = (step: IRunscopeStep): ImportConversion[] =>
  map(step).items.map((item) => item.conversion);

describe('RunscopeStepMapperService, step types (mapping page section 1)', () => {
  it('maps step_type request to a request step as exact', () => {
    const mapped = map(request);
    expect(mapped.value).toEqual({ request: { method: 'GET', url: '{{baseUrl}}/health' } });
    expect(conversions(request).every((conversion) => conversion === ImportConversion.exact)).toBe(
      true,
    );
  });

  it('maps step_type pause to a pause step as exact: the same wait', () => {
    const mapped = map({ step_type: 'pause', duration: 5, note: 'wait' });
    expect(mapped.value).toEqual({ pause: '5s', note: 'wait' });
    expect(conversions({ step_type: 'pause', duration: 5, note: 'wait' })).toEqual([
      ImportConversion.exact,
      ImportConversion.exact,
    ]);
    expect(mapped.items[0]?.reason).toContain('1 to 120');
  });

  it('reports a pause with no duration or one outside 1 to 180 as manual', () => {
    expect(map({ step_type: 'pause' }).value).toBeNull();
    expect(map({ step_type: 'pause', duration: 181 }).items[0]?.conversion).toBe(
      ImportConversion.manual,
    );
    expect(map({ step_type: 'pause', duration: 0 }).value).toBeNull();
  });

  it.each(['condition', 'ghost'])(
    'reports step_type %s as manual and writes nothing',
    (stepType) => {
      const mapped = map({ step_type: stepType });
      expect(mapped.value).toBeNull();
      expect(mapped.items).toHaveLength(1);
      expect(mapped.items[0]?.conversion).toBe(ImportConversion.manual);
      expect(mapped.items[0]?.sourcePath).toBe('/steps/0/step_type');
    },
  );

  it('reports a subtest with no target test as manual and writes nothing', () => {
    const mapped = map({ step_type: 'subtest' });
    expect(mapped.value).toBeNull();
    expect(mapped.items[0]).toMatchObject({
      sourcePath: '/steps/0/test_uuid',
      conversion: ImportConversion.manual,
    });
  });

  it.each(['mcp', 'websocket', 'curl', 'incoming'])(
    'reports the newer step type %s as manual with the assumption',
    (stepType) => {
      const mapped = map({ step_type: stepType });
      expect(mapped.value).toBeNull();
      expect(mapped.items[0]?.conversion).toBe(ImportConversion.manual);
      expect(mapped.items[0]?.reason).toContain(`step_type:${stepType}`);
    },
  );

  it('reports an unrecognised step type with the value found', () => {
    const mapped = map({ step_type: 'loop' });
    expect(mapped.value).toBeNull();
    expect(mapped.items[0]?.reason).toContain('"loop"');
  });

  it('stamps every item with the test name and the step index', () => {
    const items = map({
      ...request,
      assertions: [{ source: 'response_status', comparison: 'equal', value: '200' }],
    }).items;
    expect(items.every((item) => item.testName === 'checkout' && item.stepIndex === 0)).toBe(true);
  });
});

describe('RunscopeStepMapperService, request fields (mapping page section 1)', () => {
  it('maps method and url to request.method and request.url as exact', () => {
    const mapped = map({ step_type: 'request', method: 'post', url: 'https://x.test/a' });
    expect(mapped.value?.request).toEqual({ method: 'POST', url: 'https://x.test/a' });
  });

  it('reports a request without a url or with an unknown method as manual and writes nothing', () => {
    expect(map({ step_type: 'request', method: 'GET' }).value).toBeNull();
    expect(map({ step_type: 'request', method: 'TRACE', url: 'u' }).value).toBeNull();
    expect(conversions({ step_type: 'request', method: 'GET' })).toContain(ImportConversion.manual);
  });

  it('maps headers to request.headers as exact and joins repeated values with changes', () => {
    const single = map({ ...request, headers: { Accept: ['application/json'] } });
    expect(single.value?.request?.headers).toEqual({ Accept: 'application/json' });
    expect(
      single.items.find((item) => item.sourcePath === '/steps/0/headers/Accept')?.conversion,
    ).toBe(ImportConversion.exact);
    const repeated = map({ ...request, headers: { Accept: ['a', 'b'] } });
    expect(repeated.value?.request?.headers).toEqual({ Accept: 'a, b' });
    expect(
      repeated.items.find((item) => item.sourcePath === '/steps/0/headers/Accept')?.conversion,
    ).toBe(ImportConversion.withChanges);
  });

  it('maps a header written as a plain string, as a real export does, as exact', () => {
    const mapped = map({ ...request, headers: { Authorization: '{{auth}}', Accept: ['a'] } });
    expect(mapped.value?.request?.headers).toEqual({ Authorization: '{{auth}}', Accept: 'a' });
    expect(
      mapped.items.find((item) => item.sourcePath === '/steps/0/headers/Authorization')?.conversion,
    ).toBe(ImportConversion.exact);
  });

  it('reads a null multipart_form and null args as absent', () => {
    const mapped = map({ ...request, multipart_form: null, args: null });
    expect(mapped.value).toEqual({ request: { method: 'GET', url: '{{baseUrl}}/health' } });
    expect(mapped.items.every((item) => item.conversion === ImportConversion.exact)).toBe(true);
  });

  it('maps a JSON body to json and a non-JSON body to text', () => {
    const typed = { 'Content-Type': ['application/json'] };
    const json = map({ ...request, method: 'POST', headers: typed, body: '{"a":1}' });
    expect(json.value?.request?.json).toEqual({ a: 1 });
    expect(json.value?.request).not.toHaveProperty('text');
    const jsonItem = json.items.find((item) => item.sourcePath === '/steps/0/body');
    expect(jsonItem?.conversion).toBe(ImportConversion.exact);
    const text = map({ ...request, method: 'POST', body: 'plain words' });
    expect(text.value?.request?.text).toBe('plain words');
    expect(text.value?.request).not.toHaveProperty('json');
    expect(text.items.find((item) => item.sourcePath === '/steps/0/body')?.conversion).toBe(
      ImportConversion.exact,
    );
  });

  it('maps a pretty-printed JSON body with changes, naming the re-serialisation', () => {
    const typed = { 'content-type': ['application/json'] };
    const mapped = map({ ...request, method: 'POST', headers: typed, body: '{ "a": 1.0 }' });
    const item = mapped.items.find((found) => found.sourcePath === '/steps/0/body');
    expect(item?.conversion).toBe(ImportConversion.withChanges);
    expect(item?.reason).toContain('re-serialised');
    expect(item?.reason).not.toContain('content-type');
  });

  it('maps a JSON body with no content type with changes, naming the added header', () => {
    const mapped = map({ ...request, method: 'POST', body: '{"a":1}' });
    const item = mapped.items.find((found) => found.sourcePath === '/steps/0/body');
    expect(item?.conversion).toBe(ImportConversion.withChanges);
    expect(item?.reason).toContain('content-type of application/json is added');
    expect(item?.reason).not.toContain('re-serialised');
  });

  it('maps form to request.form as exact', () => {
    const mapped = map({ ...request, method: 'POST', form: { name: ['fixture'] } });
    expect(mapped.value?.request?.form).toEqual({ name: 'fixture' });
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/form/name')?.conversion).toBe(
      ImportConversion.exact,
    );
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/form/name')?.action).toBe(
      runscopeConfirmNameAction,
    );
  });

  it('maps multipart_form to request.multipart with changes and reports an incomplete part', () => {
    const mapped = map({
      ...request,
      method: 'POST',
      multipart_form: [{ name: 'file', value: 'a.txt' }, { name: 'orphan' }],
    });
    expect(mapped.value?.request?.multipart).toEqual([{ name: 'file', value: 'a.txt' }]);
    expect(
      mapped.items.find((item) => item.sourcePath === '/steps/0/multipart_form/0')?.conversion,
    ).toBe(ImportConversion.withChanges);
    expect(
      mapped.items.find((item) => item.sourcePath === '/steps/0/multipart_form/1')?.conversion,
    ).toBe(ImportConversion.manual);
  });

  it('keeps one body kind and reports the others as manual', () => {
    const mapped = map({ ...request, method: 'POST', body: 'x', form: { a: ['1'] } });
    expect(mapped.value?.request?.text).toBe('x');
    expect(mapped.value?.request).not.toHaveProperty('form');
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/form/a')?.conversion).toBe(
      ImportConversion.manual,
    );
  });

  it('maps args to request.query as exact and reports a repeated argument', () => {
    const mapped = map({ ...request, args: { limit: ['10'], tag: ['a', 'b'] } });
    expect(mapped.value?.request?.query).toEqual({ limit: '10' });
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/args/limit')?.conversion).toBe(
      ImportConversion.exact,
    );
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/args/tag')?.conversion).toBe(
      ImportConversion.manual,
    );
  });

  it('maps Basic auth to an Authorization header reading an env reference', () => {
    const mapped = map({
      ...request,
      auth: { auth_type: 'basic', username: 'u', password: 'hunter2-secret' },
    });
    expect(mapped.value?.request?.headers).toEqual({
      Authorization: 'Basic {{env.RUNSCOPE_CHECKOUT_STEP_0_BASIC_AUTH}}',
    });
    const authItems = mapped.items.filter((entry) => entry.sourcePath === '/steps/0/auth');
    expect(authItems.map((item) => item.conversion)).toEqual([ImportConversion.exact]);
    expect(JSON.stringify(mapped)).not.toContain('hunter2-secret');
  });

  it('reports OAuth 2.0 auth as manual without copying a credential', () => {
    const mapped = map({ ...request, auth: { auth_type: 'oauth2', access_token: 'tok-secret-1' } });
    const item = mapped.items.find((entry) => entry.sourcePath === '/steps/0/auth');
    expect(item?.conversion).toBe(ImportConversion.manual);
    expect(mapped.value?.request?.headers).toBeUndefined();
    expect(JSON.stringify(mapped)).not.toContain('tok-secret-1');
  });

  it('ignores an empty auth object', () => {
    expect(
      map({ ...request, auth: {} }).items.some((item) => item.sourcePath === '/steps/0/auth'),
    ).toBe(false);
  });

  it('maps note to the step note as exact', () => {
    const mapped = map({ ...request, note: 'health check' });
    expect(mapped.value?.note).toBe('health check');
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/note')?.conversion).toBe(
      ImportConversion.exact,
    );
  });

  it('reports fragment and skipped as manual', () => {
    const mapped = map({ ...request, fragment: 'shared', skipped: true });
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/fragment')?.conversion).toBe(
      ImportConversion.manual,
    );
    expect(mapped.items.find((item) => item.sourcePath === '/steps/0/skipped')?.conversion).toBe(
      ImportConversion.manual,
    );
    expect(
      map({ ...request, fragment: '', skipped: false }).items.some(
        (item) => item.conversion === ImportConversion.manual,
      ),
    ).toBe(false);
  });

  it('puts mapped assertions and extractions on the step and drops a manual one from the file', () => {
    const mapped = map({
      ...request,
      assertions: [
        { source: 'response_status', comparison: 'equal', value: '200' },
        { source: 'response_xml', comparison: 'equal', value: 'x' },
      ],
      variables: [{ source: 'response_json', property: 'id', name: 'currentId' }],
    });
    expect(mapped.value?.assert).toHaveLength(1);
    expect(mapped.value?.extract).toEqual([{ from: 'json', path: '$.id', as: 'currentId' }]);
    expect(
      mapped.items.find((item) => item.sourcePath === '/steps/0/assertions/1/source')?.conversion,
    ).toBe(ImportConversion.manual);
  });
});
