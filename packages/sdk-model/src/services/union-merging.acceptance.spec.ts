import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IUnionTypeReference } from '../interfaces/i-union-type-reference.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

const fixtureDirectory = new URL(
  '../../../../test/fixtures/sdk-model/normalizer/',
  import.meta.url,
);

/** Builds the union fixture's spec with one of its configs. */
async function buildUnionFixture(
  configName: string,
  rewriteSpec: (spec: string) => string = (spec) => spec,
): Promise<IInlineBuild> {
  const read = (name: string): string =>
    readFileSync(fileURLToPath(new URL(name, fixtureDirectory)), 'utf8');
  return buildInlineSdkModel(rewriteSpec(read('union-openapi.yml')), read(configName));
}

/** Finds the union a `Payment` property of the fixture is typed as. */
function findUnion({ model }: IInlineBuild, wireName: string): IUnionTypeReference {
  const type = model.models
    .find(({ name }) => name === 'Payment')
    ?.properties.find((property) => property.wireName === wireName)?.type;
  if (type?.kind !== TypeReferenceKind.union) {
    throw new Error(`Payment.${wireName} is not a union`);
  }
  return type;
}

/** Finds the union the fixture's `Payment.method` property is typed as. */
function findMethodUnion(build: IInlineBuild): IUnionTypeReference {
  return findUnion(build, 'method');
}

describe('normalizer v1 merges the variants of a $ref’d union (F7, D42)', () => {
  it('v1 merges a $ref’d union’s variants and raises one Schema/NormalizerV1Difference naming v2', async () => {
    const build = await buildUnionFixture('union-v1.stainless.yml');

    const union = findMethodUnion(build);
    const findings = build.diagnostics.filter(
      ({ code, location }) =>
        code === 'Schema/NormalizerV1Difference' &&
        location.spec?.jsonPointer === '/components/schemas/PaymentMethod',
    );

    expect(union.variants.map(({ name }) => name)).toEqual([
      'Card',
      'ApplePay',
      'GooglePay',
      'Voucher',
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toContain('normalizer v1');
    expect(findings[0]?.fix).toContain('normalizer v2');
  });

  it('keeps the nullability of a merged union: the enclosing union becomes nullable', async () => {
    const build = await buildUnionFixture('union-v1.stainless.yml');

    const fallback = findUnion(build, 'fallback');

    expect(fallback.variants.map(({ name }) => name)).toEqual(['Card', 'ApplePay', 'GooglePay']);
    expect(fallback.isNullable).toBe(true);
    expect(findUnion(build, 'method').isNullable).toBe(false);
  });

  it('v2 keeps the reference: the union is one variant of the enclosing union, its objects named, with no finding', async () => {
    const build = await buildUnionFixture('union-v2.stainless.yml');

    const union = findMethodUnion(build);

    expect(union.variants.map(({ name }) => name)).toEqual(['Card', 'WalletMethod', 'Voucher']);
    expect(union.variants[1]?.type).toMatchObject({
      kind: TypeReferenceKind.union,
      variants: [
        { name: 'ApplePay', type: { nestedName: { parentNames: ['Payment'], name: 'ApplePay' } } },
        {
          name: 'GooglePay',
          type: { nestedName: { parentNames: ['Payment'], name: 'GooglePay' } },
        },
      ],
    });
    expect(build.diagnostics.map(({ code }) => code)).not.toContain(
      'Schema/NormalizerV1Difference',
    );
  });

  it('names the inline object variants as members under the model, Payment.Voucher', async () => {
    const union = findMethodUnion(await buildUnionFixture('union-v1.stainless.yml'));

    expect(
      union.variants.map(({ type }) => type.kind === TypeReferenceKind.object && type.nestedName),
    ).toEqual([
      {
        parentNames: ['Payment'],
        name: 'Card',
        pathNames: ['Method', 'Card'],
        isComponentRoot: true,
      },
      {
        parentNames: ['Payment'],
        name: 'ApplePay',
        pathNames: ['Method', 'ApplePay'],
        isComponentRoot: true,
      },
      {
        parentNames: ['Payment'],
        name: 'GooglePay',
        pathNames: ['Method', 'GooglePay'],
        isComponentRoot: true,
      },
      {
        parentNames: ['Payment'],
        name: 'Voucher',
        pathNames: ['Method', 'Voucher'],
        isComponentRoot: true,
      },
    ]);
  });

  it('keeps a merged union exclusive when either union is a oneOf, the stricter reading (T8a)', async () => {
    const anyOfOuter = await buildUnionFixture('union-v1.stainless.yml', (spec) =>
      spec.replace(
        'How the payment is made.\n      oneOf:',
        'How the payment is made.\n      anyOf:',
      ),
    );

    expect(findMethodUnion(anyOfOuter).isExclusive).toBe(true);
  });
});
