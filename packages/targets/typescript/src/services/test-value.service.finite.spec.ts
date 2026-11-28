import {
  type IObjectTypeReference,
  noValueConstraints,
  PrimitiveKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type ITestValueContext,
  type ITestValueFindings,
  type IUnwritableShape,
  TestValueKind,
} from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  carriedNone,
  testValueService as service,
  text,
  unionOf,
  unionVariant,
} from './test-value.spec-support.js';
import { buildContext } from '../../test/acme-test-value-context.js';

describe('TestValueService: required values with no finite value (T44)', () => {
  let context: ITestValueContext;

  beforeAll(async () => {
    context = await buildContext();
  });

  it('blocks the holder of a required non-nullable self-reference rather than dropping it (T44, ruling D4-b)', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = {
      shapes,
      subject: 'model Node',
      specPointer: '/components/schemas/Node',
    };
    const node: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [
        {
          wireName: 'parent',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: false,
            isEmptyObject: false,
          },
          isRequired: true,
          description: null,
          ...carriedNone,
        },
        {
          wireName: 'next',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: true,
            isEmptyObject: false,
          },
          isRequired: true,
          description: null,
          ...carriedNone,
        },
      ],
      additionalProperties: null,
      isClosed: false,
      composedModels: [],
      unmergedTypes: [],
      objectConstraints: null,
      description: null,
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };
    const inside = { ...context, findings, modelsInProgress: ['Node'] };

    expect(service.renderPrunedValue(node, 'node', inside)).toEqual({
      result: null,
      leftOut: [],
      blocking: [
        {
          kind: TestValueKind.omitted,
          name: 'parent',
          reason: 'a value with no finite value, such as a model that contains itself',
          subject: 'model Node',
          specPointer: '/components/schemas/Node',
          source: node.properties[0]?.type,
        },
      ],
    });
    expect(shapes).toEqual([]);
    expect(
      service.renderValue(node, 'node', { ...context, modelsInProgress: ['Node'] }),
    ).toBeNull();
  });

  it('skips a union variant that needs a model already being filled, for the next variant, and records nothing (T10)', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = { shapes, subject: 'model Node', specPointer: null };
    const group: IObjectTypeReference = {
      kind: TypeReferenceKind.object,
      properties: [
        {
          wireName: 'parent',
          type: {
            kind: TypeReferenceKind.model,
            name: 'Node',
            isNullable: false,
            isEmptyObject: false,
          },
          isRequired: true,
          description: null,
          ...carriedNone,
        },
      ],
      additionalProperties: null,
      isClosed: false,
      composedModels: [],
      unmergedTypes: [],
      objectConstraints: null,
      description: null,
      isEmptyObject: false,
      nestedName: null,
      isNullable: false,
      namingOverrides: [],
      hasArraySuffix: false,
    };
    const union = unionOf(group, text);
    const inside = { ...context, modelsInProgress: ['Node'] };

    expect(service.renderValue(union, 'leaf', { ...inside, findings })).toBe("'leaf'");
    expect(shapes).toEqual([]);
    expect(service.renderValue(union, 'leaf', inside)).toBe("'leaf'");
    expect(
      service.renderValue({ ...union, variants: [unionVariant(group)] }, 'leaf', {
        ...inside,
        findings,
      }),
    ).toBeNull();
    expect(shapes).toEqual([]);
  });

  it('skips a union variant on any testValue refusal, not only recursion, and records nothing (T10)', () => {
    const shapes: IUnwritableShape[] = [];
    const findings: ITestValueFindings = { shapes, subject: 'parameter id', specPointer: null };
    const lookahead = { ...text, constraints: { ...noValueConstraints, pattern: '(?=a)b' } };
    const union = unionOf(lookahead, { ...text, primitive: PrimitiveKind.integer });

    expect(service.renderValue(union, 'id', { ...context, findings })).toBe('0');
    expect(shapes).toEqual([]);
    expect(service.renderValue(union, 'id', context)).toBe('0');
  });
});
