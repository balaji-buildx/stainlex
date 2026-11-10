import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ParameterPassing } from '../enums/parameter-passing.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import { SurfaceExtractionException } from '../exceptions/surface-extraction.exception.js';
import { compareOrdinal } from './surface-type-text.js';
import { TypeScriptSurfaceReader } from './typescript.surface-reader.js';

/** The fixture SDK written as source, with its entry at `index.ts`. */
const sdkDirectory = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'parity-surface-ts',
);

const reader = new TypeScriptSurfaceReader();

describe('TypeScriptSurfaceReader', () => {
  it('reads a resource method at the client path, by position', async () => {
    const surface = await reader.read(sdkDirectory);

    expect(surface.target).toBe('typescript');
    expect(surface.symbols.find((symbol) => symbol.path === 'Client.items.retrieve')).toEqual({
      path: 'Client.items.retrieve',
      kind: SurfaceSymbolKind.method,
      typeText: '(string, ClientOptions?) => Promise<Item>',
      isOptional: false,
      isNullable: false,
      parameters: [
        { name: 'itemID', passing: ParameterPassing.positional, isOptional: false },
        { name: 'options', passing: ParameterPassing.positional, isOptional: true },
      ],
    });
  });

  it('reads an instance member under its type with `#`', async () => {
    const surface = await reader.read(sdkDirectory);

    expect(surface.symbols.find((symbol) => symbol.path === 'Item#id')).toEqual({
      path: 'Item#id',
      kind: SurfaceSymbolKind.property,
      typeText: 'string',
      isOptional: false,
      isNullable: false,
      parameters: [],
    });
    expect(surface.symbols.find((symbol) => symbol.path === 'ClientOptions#apiKey')).toMatchObject({
      isOptional: true,
      isNullable: true,
    });
  });

  it('sorts the symbols by ordinal path, each path once', async () => {
    const paths = (await reader.read(sdkDirectory)).symbols.map((symbol) => symbol.path);

    expect(paths).toEqual([...paths].sort(compareOrdinal));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(
      expect.arrayContaining(['Client', 'Client.constructor', 'Client.items.retrieve', 'Item#id']),
    );
  });

  it('merges overloads and gives a merged class and namespace one kind', async () => {
    const surface = await reader.read(sdkDirectory);

    expect(surface.symbols.find((symbol) => symbol.path === 'Items')?.kind).toBe(
      SurfaceSymbolKind.class,
    );
    expect(surface.symbols.find((symbol) => symbol.path === 'Items#stream')).toMatchObject({
      typeText: '(string) => Promise<Item> & (string, ...Array<string>) => Promise<Array<Item>>',
      parameters: [
        { name: 'itemID', passing: ParameterPassing.positional, isOptional: false },
        { name: 'flags', passing: ParameterPassing.rest, isOptional: true },
      ],
    });
  });

  it('maps index, call and construct signatures onto property and method', async () => {
    const declarationDirectory = join(sdkDirectory, '..', 'parity-surface');
    const symbols = (await reader.read(declarationDirectory)).symbols.filter((symbol) =>
      symbol.path.startsWith('Metadata#'),
    );

    expect(symbols.map((symbol) => [symbol.path, symbol.kind, symbol.typeText])).toEqual([
      ['Metadata#()', SurfaceSymbolKind.method, '(string) => boolean'],
      ['Metadata#[string]', SurfaceSymbolKind.property, 'unknown'],
      ['Metadata#new()', SurfaceSymbolKind.method, '(number) => Metadata'],
      ['Metadata#version', SurfaceSymbolKind.property, 'number'],
    ]);
  });

  it('rejects a directory that holds no entry module', async () => {
    await expect(reader.read(join(sdkDirectory, 'absent'))).rejects.toThrow(
      SurfaceExtractionException,
    );
  });
});
