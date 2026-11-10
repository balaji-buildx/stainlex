import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SurfaceMemberKind } from '../enums/surface-member-kind.enum.js';
import { SurfaceDeclarationKind } from '../enums/surface-declaration-kind.enum.js';
import { SurfaceExtractionException } from '../exceptions/surface-extraction.exception.js';
import type { ISdkSurface } from '../interfaces/i-sdk-surface.js';
import type { ISurfaceExport } from '../interfaces/i-surface-export.js';
import type { ISurfaceMember } from '../interfaces/i-surface-member.js';
import { extractSurface } from './surface-extractor.js';
import { describeTypeText } from './surface-type-text.js';

/** The tiny fixture SDK: an entry that re-exports from one declaration file. */
const fixtureDirectory = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'parity-surface',
);

/** The fixture's surface, extracted once. */
const surface: ISdkSurface = extractSurface(join(fixtureDirectory, 'index.d.ts'));

/**
 * Finds one export of the fixture by its path.
 *
 * @param path - the qualified path.
 * @returns the export.
 */
function exportAt(path: string): ISurfaceExport {
  const found = surface.exports.find((entry) => entry.path === path);
  if (found === undefined) {
    throw new Error(`No export at ${path}.`);
  }
  return found;
}

/**
 * Finds one member of an export by its name and whether it is static.
 *
 * @param path - the export's path.
 * @param name - the member's name.
 * @param isStatic - whether the member is static.
 * @returns the member, or `undefined`.
 */
function memberOf(path: string, name: string, isStatic = false): ISurfaceMember | undefined {
  return exportAt(path).members.find(
    (member) => member.name === name && member.isStatic === isStatic,
  );
}

describe('surface extractor: exports', () => {
  it('lists every export path, resolving re-exports, `export import` and namespace members', () => {
    expect(surface.exports.map((entry) => entry.path)).toEqual([
      'Alpha',
      'Alpha.Params',
      'BaseClient',
      'Beta',
      'Beta.Params',
      'Client',
      'Client.ClientRequestOptions',
      'Client.Constrained',
      'Client.Defaulted',
      'Client.Item',
      'Client.ItemPage',
      'Client.Items',
      'Client.Items.Item',
      'Client.Items.ItemRetrieveParams',
      'Client.ItemsResource',
      'Client.Page',
      'Client.PageResponse',
      'Client.Swapped',
      'ClientOptions',
      'Cycle',
      'Cycle.Self',
      'Cycle.marker',
      'ItemsType',
      'Keyed',
      'Metadata',
      'Pager',
      'Pages',
      'Pages.PageInfo',
      'Pages.default',
      'RequestOptions',
      'Shapes',
      'UsesParams',
      'default',
      'marker',
      'toFile',
    ]);
  });

  it('resolves the default export to the declaration it renames, with both merged kinds', () => {
    expect(exportAt('default')).toMatchObject({
      declaredName: 'Client',
      kinds: [SurfaceDeclarationKind.class, SurfaceDeclarationKind.namespace],
      bases: ['BaseClient'],
    });
    expect(exportAt('Client.ItemsResource').declaredName).toBe('Items');
    expect(
      ['Client.Items', 'Client.ItemsResource', 'default', 'Client.Item'].map(
        (path) => exportAt(path).membersListedAt,
      ),
    ).toEqual(['Client.Items', 'Client.Items', 'Client', null]);
    expect(exportAt('Client.Page')).toMatchObject({
      declaredName: 'Page',
      kinds: [SurfaceDeclarationKind.class],
    });
  });

  it('follows a type alias that only renames another type declaration to that declaration', () => {
    expect(exportAt('Client.ClientRequestOptions')).toMatchObject({
      declaredName: 'RequestOptions',
      kinds: [SurfaceDeclarationKind.typeAlias],
    });
    expect(exportAt('Client.ClientRequestOptions').members.map((member) => member.name)).toEqual([
      'signal',
      'timeout',
    ]);
    expect(exportAt('Client.ItemPage')).toMatchObject({
      declaredName: 'ItemPage',
      type: { text: 'Page<Item>' },
    });
  });

  it('follows a generic alias that passes its own type parameters through, in order, to that declaration', () => {
    expect(exportAt('Client.PageResponse')).toMatchObject({
      declaredName: 'PageResponse',
      kinds: [SurfaceDeclarationKind.interface],
    });
    expect(exportAt('Client.PageResponse').members.map((member) => member.name)).toEqual(['data']);
    for (const path of ['Client.Constrained', 'Client.Defaulted']) {
      expect(exportAt(path), `${path} has a constraint or a default, so it is kept`).toMatchObject({
        kinds: [SurfaceDeclarationKind.typeAlias],
      });
    }
    expect(exportAt('Client.Swapped')).toMatchObject({
      declaredName: 'Swapped',
      kinds: [SurfaceDeclarationKind.typeAlias],
      type: { text: 'Map<Value, Key>' },
    });
  });

  it('gives a type alias its aliased type and a function its signatures', () => {
    expect(exportAt('toFile').signatures).toEqual([
      {
        parameters: [
          {
            name: 'value',
            isOptional: false,
            isRest: false,
            type: { text: 'Blob | string', isNullable: false, isUndefinable: false },
          },
          {
            name: 'name',
            isOptional: true,
            isRest: false,
            type: { text: 'string', isNullable: false, isUndefinable: false },
          },
        ],
        returnType: { text: 'Promise<File>', isNullable: false, isUndefinable: false },
      },
    ]);
  });

  it('lists the reachable module files without extensions', () => {
    expect(surface.files).toEqual(['client', 'index', 'pages']);
  });
});

describe('surface extractor: export forms', () => {
  it('tells a type-only export from a value export', () => {
    expect(
      ['Client', 'ItemsType', 'ClientOptions', 'RequestOptions', 'toFile'].map(
        (path) => exportAt(path).isTypeOnly,
      ),
    ).toEqual([false, true, true, true, false]);
  });

  it('ends a namespace cycle at the path that lists its members', () => {
    expect(exportAt('Cycle.Self')).toMatchObject({
      declaredName: 'Cycle',
      membersListedAt: 'Cycle',
    });
  });

  it('reads a module re-exported as a namespace, and a default-exported class by its name', () => {
    expect(exportAt('Pages')).toMatchObject({
      declaredName: 'Pages',
      kinds: [SurfaceDeclarationKind.namespace],
      membersListedAt: 'Pages',
    });
    expect(exportAt('Pages.default').declaredName).toBe('Pager');
    expect(['Client', 'Pages.PageInfo', 'Pages'].map((path) => exportAt(path).declaredIn)).toEqual([
      'client',
      'pages',
      'pages',
    ]);
    expect(exportAt('Pager').declaredName).toBe('Pager');
  });

  it('names a reference by its export path only when another export shares its name', () => {
    expect(
      exportAt('UsesParams').members.map((member) => [member.name, member.type?.text]),
    ).toEqual([
      ['alpha', 'Alpha.Params'],
      ['beta', 'Beta.Params'],
      ['owner', 'Owner'],
    ]);
  });
});

describe('surface extractor: members', () => {
  it('splits optionality and nullability out of the type text', () => {
    expect(memberOf('ClientOptions', 'apiKey')).toMatchObject({
      isOptional: true,
      type: { text: 'ApiKeySetter | string', isNullable: true, isUndefinable: true },
    });
    expect(memberOf('ClientOptions', 'baseURL')?.type).toEqual({
      text: 'string',
      isNullable: true,
      isUndefinable: false,
    });
    expect(memberOf('Client.Item', 'owner')).toMatchObject({
      isOptional: false,
      type: { text: 'Owner', isNullable: true },
    });
    expect(memberOf('Client.Item', 'tags')?.type?.text).toBe('Array<string>');
    expect(memberOf('Client.Item', 'kind')?.type?.text).toBe('"a" | "b"');
  });

  it('includes inherited and protected members, and leaves out private ones', () => {
    const names = exportAt('Client').members.map((member) => `${member.kind}:${member.name}`);
    expect(names).toEqual([
      'property:DEFAULT_TIMEOUT',
      'property:NestedHelper',
      'property:apiKey',
      'method:authHeaders',
      'constructor:constructor',
      'property:items',
      'method:withOptions',
    ]);
    expect(memberOf('Client', 'authHeaders')?.isProtected).toBe(true);
    expect(memberOf('Client', 'NestedHelper', true)?.type?.text).toBe('typeof BaseClient');
  });

  it('names a member keyed by a well-known symbol as the source writes it', () => {
    expect(exportAt('Client.Page').members.map((member) => member.name)).toEqual([
      '[Symbol.asyncIterator]',
      'constructor',
      'data',
      'hasNextPage',
    ]);
  });

  it('names a member keyed by a unique symbol as its source writes it, never by the compiler id', () => {
    expect(exportAt('Keyed').members.map((member) => member.name)).toEqual(['[marker]']);
    expect(JSON.stringify(surface)).not.toContain('__@');
  });

  it('names a destructured constructor parameter by its position', () => {
    expect(memberOf('Client', 'constructor')).toMatchObject({
      kind: SurfaceMemberKind.constructor,
      signatures: [
        {
          parameters: [
            {
              name: 'arg0',
              isOptional: true,
              isRest: false,
              type: { text: 'ClientOptions', isNullable: false, isUndefinable: false },
            },
          ],
        },
      ],
    });
  });

  it('lists the members of a type alias written as an object literal', () => {
    expect(exportAt('RequestOptions').members.map((member) => member.name)).toEqual([
      'signal',
      'timeout',
    ]);
  });
});

describe('surface extractor: signatures and normalised members', () => {
  it('records index, call and construct signatures, and readonly members', () => {
    expect(
      exportAt('Metadata').members.map((member) => ({
        name: member.name,
        kind: member.kind,
        isReadonly: member.isReadonly,
        type: member.type?.text ?? null,
        signatures: member.signatures.length,
      })),
    ).toEqual([
      {
        name: '()',
        kind: SurfaceMemberKind.callSignature,
        isReadonly: false,
        type: null,
        signatures: 1,
      },
      {
        name: '[string]',
        kind: SurfaceMemberKind.indexSignature,
        isReadonly: false,
        type: 'unknown',
        signatures: 0,
      },
      {
        name: 'new()',
        kind: SurfaceMemberKind.constructSignature,
        isReadonly: false,
        type: null,
        signatures: 1,
      },
      {
        name: 'version',
        kind: SurfaceMemberKind.property,
        isReadonly: true,
        type: 'number',
        signatures: 0,
      },
    ]);
  });

  it('normalises equal types that are printed differently', () => {
    expect(
      Object.fromEntries(
        exportAt('Shapes').members.map((member) => [member.name, member.type?.text]),
      ),
    ).toEqual({
      callback: '(string, ?number) => void',
      frozen: 'ReadonlyArray<string>',
      keys: 'keyof (Item | Owner)',
      quoted: '{ "b-c": number; a: string; readonly d: boolean }',
      record: 'Record<string, number>',
    });
  });
});

describe('surface extractor: resource methods', () => {
  it('walks the client properties that hold a resource, keeping overloads in order', () => {
    expect(surface.resourceMethods.map((method) => method.path)).toEqual([
      'items.retrieve',
      'items.stream',
    ]);
    const stream = surface.resourceMethods[1]?.signatures ?? [];
    expect(stream.map((signature) => signature.returnType.text)).toEqual([
      'Promise<Item>',
      'Promise<Page<Item>>',
    ]);
    expect(stream[1]?.parameters[1]).toMatchObject({ name: 'flags', isRest: true });
  });

  it('keeps the params and per-call options arguments of a resource method', () => {
    const retrieve = surface.resourceMethods[0]?.signatures[0]?.parameters ?? [];
    expect(retrieve.map((parameter) => [parameter.name, parameter.isOptional])).toEqual([
      ['itemID', false],
      ['params', true],
      ['options', true],
    ]);
    expect(retrieve[1]?.type).toEqual({
      text: 'ItemRetrieveParams',
      isNullable: true,
      isUndefinable: true,
    });
  });
});

describe('surface extractor: failures and normalisation', () => {
  it('refuses an entry whose own relative import does not resolve', () => {
    expect(() => extractSurface(join(fixtureDirectory, 'broken.d.ts'))).toThrow(
      SurfaceExtractionException,
    );
  });

  it('refuses type text that is not exactly one type', () => {
    expect(() => describeTypeText('string )')).toThrow(SurfaceExtractionException);
  });

  it('refuses an entry file that does not exist', () => {
    expect(() => extractSurface(join(fixtureDirectory, 'absent.d.ts'))).toThrow(
      SurfaceExtractionException,
    );
  });

  it('gives the same text for differently printed forms of one type', () => {
    expect(describeTypeText(`Shared.Item[] |  'x' | null | Array<B.Owner>`)).toEqual(
      describeTypeText(`"x" | Array<Owner> | Array<Item> | null`),
    );
    expect(describeTypeText(`{ b?: string; a: Foo.Bar }`).text).toBe('{ a: Bar; b?: string }');
    expect(describeTypeText(`(A | B)['k'] | readonly (C | D)[]`).text).toBe(
      '(A | B)["k"] | ReadonlyArray<C | D>',
    );
    expect(describeTypeText(`{ [k: string]: unknown }`)).toEqual(
      describeTypeText(`Record<string, unknown>`),
    );
    expect(describeTypeText(`(x: A.B) => void`).text).toBe('(B) => void');
  });
});
