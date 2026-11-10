import { EOL } from 'node:os';

import { describe, expect, it } from 'vitest';

import { BaseStainlexClient } from '../client-base';
import { toFile, type ToFileInput } from './to-file';
import type { BlobShaped, Uploadable } from './uploads';

/** A blob-shaped plain object over the text given, as a `Blob` from another package or realm is. */
function buildBlobShaped(text: string, type: string): BlobShaped {
  const bytes = new TextEncoder().encode(text);
  const shaped: BlobShaped = {
    size: bytes.byteLength,
    type,
    arrayBuffer: () => Promise.resolve(bytes.slice().buffer),
    slice: () => shaped,
    text: () => Promise.resolve(text),
  };
  return shaped;
}

/** An async iterable over the parts given. */
async function* partsOf(
  ...parts: Array<string | Blob | Uint8Array>
): AsyncGenerator<string | Blob | Uint8Array> {
  for (const part of parts) {
    await Promise.resolve();
    yield part;
  }
}

describe('toFile (AN-M2b 3)', () => {
  it('a nameless Blob gets unknown_file and keeps its type', async () => {
    const file = await toFile(new Blob(['abc'], { type: 'text/plain' }));

    expect(file.name).toBe('unknown_file');
    expect(file.type).toBe('text/plain');
    expect(await file.text()).toBe('abc');
  });

  it('an untyped value gets the fallback type application/octet-stream (M2-Q19)', async () => {
    const file = await toFile(new TextEncoder().encode('# my file contents'), 'README.md');

    expect(file.name).toBe('README.md');
    expect(file.type).toBe('application/octet-stream');
    expect(await file.text()).toBe('# my file contents');
  });

  it('a File with no name or options given is returned as it came', async () => {
    const original = new File(['x'], 'x.txt');

    expect(await toFile(original)).toBe(original);
  });

  it('a File renamed keeps its bytes and its type', async () => {
    const file = await toFile(new File(['x'], 'x.txt', { type: 'text/plain' }), 'y.txt');

    expect([file.name, file.type, await file.text()]).toEqual(['y.txt', 'text/plain', 'x']);
  });

  it('a Response is named after the last segment of its URL path', async () => {
    const response = new Response('data', { headers: { 'content-type': 'text/csv' } });
    Object.defineProperty(response, 'url', { value: 'https://files.example.invalid/a/b.csv?v=2' });

    const file = await toFile(response);

    expect([file.name, file.type, await file.text()]).toEqual(['b.csv', 'text/csv', 'data']);
  });

  it('an async iterable takes the type of its first typed part unless options give one', async () => {
    const typed = await toFile(partsOf('a', new Blob(['b'], { type: 'text/markdown' })), 'n.md');
    const overridden = await toFile(partsOf(new Blob(['c'], { type: 'text/markdown' })), 'n.txt', {
      type: 'text/plain',
    });

    expect([typed.type, await typed.text()]).toEqual(['text/markdown', 'ab']);
    expect(overridden.type).toBe('text/plain');
  });

  it('a plain { url, blob() } object is read as a response, named after its URL path (AN-M2b 3)', async () => {
    const responseShaped: ToFileInput = {
      url: 'https://files.example.invalid/exports/data.json',
      blob: () => Promise.resolve(buildBlobShaped('{}', 'application/json')),
    };

    const file = await toFile(responseShaped);

    expect([file.name, file.type, await file.text()]).toEqual(['data.json', 'application/json', '{}']);
  });

  it('a plain blob-like object is read through arrayBuffer() (AN-M2b 3)', async () => {
    const file = await toFile(buildBlobShaped('foreign', 'text/plain'), 'foreign.txt');

    expect([file.name, file.type, await file.text()]).toEqual(['foreign.txt', 'text/plain', 'foreign']);
  });

  it('a renamed File keeps its lastModified unless options give one', async () => {
    const original = new File(['x'], 'x.txt', { lastModified: 1_000 });

    expect((await toFile(original, 'y.txt')).lastModified).toBe(1_000);
    expect((await toFile(original, 'y.txt', { lastModified: 2_000 })).lastModified).toBe(2_000);
  });

  it('a Buffer slice from a shared pool keeps only its own bytes', async () => {
    const pooled = Buffer.from('xxhelloxx').subarray(2, 7);

    expect(await (await toFile(pooled, 'hello.txt')).text()).toBe('hello');
  });

  it('a stream whose path is a URL is named after its last segment', async () => {
    const stream = Object.assign(partsOf('x'), { path: new URL('file:///tmp/exports/report.csv') });

    expect((await toFile(stream)).name).toBe('report.csv');
  });

  it('a promise of a value is awaited', async () => {
    const file = await toFile(Promise.resolve(new ArrayBuffer(3)), 'three.bin');

    expect(file.size).toBe(3);
  });

  it('a { url } with no blob() is neither typed nor read as a response', async () => {
    // @ts-expect-error -- a value with a url but no blob() is not a ToFileInput.
    const call = toFile({ url: 'https://files.example.invalid/a.pdf' });

    await expect(call).rejects.toBeInstanceOf(TypeError);
  });

  it('a blob-like object with no text() is neither typed nor read as a blob', async () => {
    const withoutText = {
      size: 1,
      type: 'text/plain',
      arrayBuffer: (): Promise<ArrayBuffer> => Promise.resolve(new ArrayBuffer(1)),
      slice: (): undefined => undefined,
    };

    // @ts-expect-error -- a blob-like value with no text() is not a ToFileInput.
    await expect(toFile(withoutText)).rejects.toBeInstanceOf(TypeError);
  });

  it('a value it cannot read throws TypeError', async () => {
    const unreadable: unknown = 42;

    await expect(toFile(unreadable as Blob)).rejects.toBeInstanceOf(TypeError);
  });
});

describe('the client static toFile', () => {
  it('is toFile itself, so Client.toFile(...) works as in the published SDK', () => {
    expect(BaseStainlexClient.toFile).toBe(toFile);
  });
});

describe('toFile options and upload types, as the published SDK types them', () => {
  it('passes FilePropertyBag endings through to the File', async () => {
    const file = await toFile(partsOf('a\nb'), 'notes.txt', { endings: 'native' });

    expect(await file.text()).toBe(`a${EOL}b`);
  });

  it('uploads a named Blob, as a BunFile is, under its name', async () => {
    const bunFile: Uploadable = Object.assign(new Blob(['x'], { type: 'text/plain' }), {
      name: 'notes.txt',
    });

    const file = await toFile(bunFile);

    expect(file.name).toBe('notes.txt');
    expect(file.type).toBe('text/plain');
  });
});
