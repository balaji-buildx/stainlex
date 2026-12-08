import { fileURLToPath } from 'node:url';

import type { IMethodModel, IParameterModel, ISdkModel } from '@stainlex/sdk-model';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { testValueOmittedCode } from '../constants/test-value-omitted-code.constant.js';
import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import { createTestValueModule } from '../test-value.module.js';
import { buildPlainContext } from './test-value-deriver.spec-support.js';

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/writer-kit/test-value-deriver/', import.meta.url),
);
const { parts, testValueDeriverService } = createTestValueModule('stub');
let model: ISdkModel;

beforeAll(async () => {
  model = await buildFixtureModel(fixtureDirectory, ['typescript']);
});

/** Finds a method of the fixture's one resource. */
function findMethod(name: string): IMethodModel {
  const method = model.resources[0]?.methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`${name} was not built`);
  }
  return method;
}

/** Finds a parameter of a method by wire name. */
function findParameter(method: IMethodModel, wireName: string): IParameterModel {
  const parameter = method.parameters.find((candidate) => candidate.wireName === wireName);
  if (parameter === undefined) {
    throw new Error(`${wireName} was not built`);
  }
  return parameter;
}

/** Derives a parameter's value, taking its spec example first. */
function deriveParameter(method: IMethodModel, wireName: string): TestValue | null {
  const { type, example } = findParameter(method, wireName);
  return testValueDeriverService.deriveValue(
    type,
    wireName,
    buildPlainContext(model, true),
    example,
  );
}

/** Wraps a scalar as the deriver gives it. */
const scalar = (value: string | number | boolean | null): TestValue => ({
  kind: TestValueKind.scalar,
  value,
});

describe('TestValueDeriverService through a reader that knows no target (task 473)', () => {
  it('honours bounds, lengths, a pattern, the byte format and item counts', () => {
    const list = findMethod('list');
    expect(deriveParameter(list, 'limit')).toEqual(scalar(5));
    expect(deriveParameter(list, 'label')).toEqual(scalar('labelxxxxxxx'));
    expect(deriveParameter(list, 'code')).toEqual(scalar('AAA-0000'));
    const blob = deriveParameter(list, 'blob');
    expect(blob?.kind === TestValueKind.scalar && String(blob.value).length).toBeGreaterThanOrEqual(
      5,
    );
    expect(deriveParameter(list, 'tags')).toEqual({
      kind: TestValueKind.list,
      items: [scalar('tags'), scalar('tags')],
    });
    const ratio = deriveParameter(list, 'ratio');
    expect(ratio?.kind === TestValueKind.scalar && Number(ratio.value)).toBeGreaterThan(0);
  });

  it('takes a valid example and derives past one its schema refuses', () => {
    const list = findMethod('list');
    expect(deriveParameter(list, 'region')).toEqual(scalar('eu-west-1'));
    expect(deriveParameter(list, 'short')).toEqual(scalar('short'));
  });

  it('gives a oneOf a value that matches one variant alone', () => {
    const create = findMethod('create');
    const shape = deriveParameter(create, 'shape');
    expect(shape).toEqual(scalar('shape'));
  });

  it('cuts a model that contains itself and blocks it as a value with no valid derivation (D4)', () => {
    const create = findMethod('create');
    const { type } = findParameter(create, 'node');
    const outcome = testValueDeriverService.derivePrunedValue(
      type,
      'node',
      buildPlainContext(model, true),
      null,
    );
    expect(outcome.result).toBeNull();
    expect(outcome.blocking.map(({ name }) => name)).toEqual(['child']);
    const [cause] = outcome.blocking;
    if (cause === undefined) {
      throw new Error('no cause');
    }
    expect(
      parts.testValueFindingService.toOmissionWarning(cause, 'the test is skipped'),
    ).toMatchObject({ code: testValueOmittedCode });
  });

  it('marks the body fields minProperties needs required in the plain call too (task 474 fix round 2)', () => {
    const template = findParameter(findMethod('list'), 'label');
    const optional = (wireName: string): IParameterModel => ({
      ...template,
      wireName,
      name: wireName,
      isRequired: false,
      isSoftRequired: false,
    });
    const constraints = {
      minProperties: 1,
      maxProperties: null,
      undeclaredRequired: [],
      requiredAlternatives: [],
      forbiddenSets: [],
      composedRequired: [],
    };
    const select = (includesOptional: boolean): Array<[string, boolean]> =>
      testValueDeriverService
        .selectParamsFields(
          [optional('first'), optional('second')],
          constraints,
          buildPlainContext(model, includesOptional),
        )
        .result.map(({ wireName, isRequired }) => [wireName, isRequired]);

    expect(select(false)).toEqual([['first', true]]);
    expect(select(true)).toEqual([
      ['first', true],
      ['second', false],
    ]);
  });

  it('refuses a query list of objects (T15)', () => {
    const filter = findMethod('filter');
    const { type } = findParameter(filter, 'where');
    const outcome = testValueDeriverService.deriveQueryValue(
      type,
      'where',
      buildPlainContext(model, true),
      null,
    );
    expect(outcome.result).toBeNull();
    expect(outcome.blocking.map(({ reason }) => reason)).toEqual([
      'a list of objects, which a query string cannot encode',
    ]);
  });

  it('skips an operation no mock answers with success (T16) and one with no authentication (T17)', () => {
    const context = buildPlainContext(model, true);
    const { testValueFindingService } = parts;
    expect(
      testValueFindingService.findOperationSkip(findMethod('upgrade'), context, null)?.reason,
    ).toBe('a WebSocket upgrade (101), which no mock answers');
    expect(
      testValueFindingService.findOperationSkip(findMethod('ping'), context, null)?.reason,
    ).toBe(
      'one with no authentication (its only security alternative is {}), while the test client sends credentials',
    );
    expect(testValueFindingService.findOperationSkip(findMethod('list'), context, null)).toBeNull();
  });
});
