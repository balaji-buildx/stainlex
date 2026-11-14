import { describe, expect, it } from 'vitest';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestOmittedValue } from '../interfaces/i-test-omitted-value.js';
import type { ITestValueEntry } from '../interfaces/i-test-value-entry.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import { TestValueOmissionService } from './test-value-omission.service.js';

/** A value with no derivation, for `name`. */
function omitted(name: string): ITestOmittedValue {
  return {
    kind: TestValueKind.omitted,
    name,
    reason: 'a value with none',
    subject: 'parameter body of method pets.create',
    specPointer: '/paths/~1pets/post',
  };
}

/** An entry of an object. */
function entry(wireName: string, value: TestValue, isOptional: boolean): ITestValueEntry {
  return { wireName, value, isOptional };
}

/** An object of entries. */
function object(...entries: ITestValueEntry[]): TestValue {
  return { kind: TestValueKind.object, entries };
}

const scalar: TestValue = { kind: TestValueKind.scalar, value: 'name' };

describe('TestValueOmissionService.pruneValue (T11, D4)', () => {
  const service = new TestValueOmissionService();

  it('leaves out an optional entry holding a value with no derivation, and keeps the rest', () => {
    const cause = omitted('tag');

    const outcome = service.pruneValue(
      object(entry('name', scalar, false), entry('tag', cause, true)),
    );

    expect(outcome).toEqual({
      result: object(entry('name', scalar, false)),
      leftOut: [{ wireName: 'tag', cause }],
      blocking: [],
    });
  });

  it('walks up through required entries to the nearest optional one and leaves that out', () => {
    const cause = omitted('mode');
    const config = object(entry('mode', cause, false));

    const outcome = service.pruneValue(
      object(entry('name', scalar, false), entry('config', config, true)),
    );

    expect(outcome.result).toEqual(object(entry('name', scalar, false)));
    expect(outcome.leftOut).toEqual([{ wireName: 'config', cause }]);
  });

  it('is blocked by a value that only required entries hold', () => {
    const cause = omitted('mode');

    const outcome = service.pruneValue(
      object(entry('config', object(entry('mode', cause, false)), false)),
    );

    expect(outcome).toEqual({ result: null, leftOut: [], blocking: [cause] });
  });

  it('reports nothing left out inside an object that is blocked, as none of it is sent (review M3)', () => {
    const cause = omitted('mode');

    const outcome = service.pruneValue(
      object(entry('mode', cause, false), entry('tag', omitted('tag'), true)),
    );

    expect(outcome).toEqual({ result: null, leftOut: [], blocking: [cause] });
  });

  it('is blocked by a list whose item has no derivation', () => {
    const cause = omitted('items');

    const outcome = service.pruneValue({ kind: TestValueKind.list, items: [cause] });

    expect(outcome).toEqual({ result: null, leftOut: [], blocking: [cause] });
  });

  it('takes a oneOf value that may match more than one variant out the same way, naming the variants (U1)', () => {
    const subnet: TestValue = {
      kind: TestValueKind.ambiguous,
      value: scalar,
      name: 'subnet',
      variantNames: ['V0', 'V1'],
      subject: 'parameter body of method things.create',
      specPointer: '/paths/~1things/post',
    };

    const outcome = service.pruneValue(object(entry('subnet', subnet, true)));

    expect(outcome.result).toEqual(object());
    expect(outcome.leftOut).toEqual([
      {
        wireName: 'subnet',
        cause: {
          kind: TestValueKind.omitted,
          name: 'subnet',
          reason: 'a oneOf value that may match V0, V1',
          subject: 'parameter body of method things.create',
          specPointer: '/paths/~1things/post',
        },
      },
    ]);
  });

  it('keeps a value that holds nothing to take out unchanged', () => {
    const value = object(
      entry('name', scalar, false),
      entry('tags', { kind: TestValueKind.list, items: [scalar] }, true),
    );

    expect(service.pruneValue(value)).toEqual({ result: value, leftOut: [], blocking: [] });
  });
});
