import { describe, expect, it } from 'vitest';

import { toFile } from './to-file';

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

  it('a promise of a value is awaited', async () => {
    const file = await toFile(Promise.resolve(new ArrayBuffer(3)), 'three.bin');

    expect(file.size).toBe(3);
  });

  it('a value it cannot read throws TypeError', async () => {
    const unreadable: unknown = 42;

    await expect(toFile(unreadable as Blob)).rejects.toBeInstanceOf(TypeError);
  });
});
