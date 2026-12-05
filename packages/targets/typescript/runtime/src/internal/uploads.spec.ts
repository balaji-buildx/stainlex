import { createReadStream, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient } from '../client-base';
import type { Fetch } from './builtin-types';
import { StainlexError } from '../core/error';
import {
  checkFileSupport,
  createForm,
  isBlobShaped,
  isFileShaped,
  isResponseShaped,
  multipartFormRequestOptions,
  type BlobShaped,
} from './uploads';

/** A directory for the real files the read-stream specs upload. */
const fileDirectory = mkdtempSync(join(tmpdir(), 'stainlex-uploads-runtime-'));

const client = new BaseStainlexClient({ apiKey: 'key', baseURL: 'https://api.example.invalid' });

/** The name and text value of each part of a form, in order; a file part shows as `file:<name>`. */
function describeParts(form: FormData): string[] {
  return [...form.entries()].map(([name, value]) =>
    typeof value === 'string' ? `${name}=${value}` : `${name}=file:${value.name}`,
  );
}

/** The one file part of a form under `name`. */
function requireFilePart(form: FormData, name: string): File {
  const value = form.get(name);
  if (!(value instanceof File)) {
    throw new Error(`no file part named ${name}`);
  }
  return value;
}

/** An async iterable of the chunks given, readable once, like a Node read stream. */
function oneShotChunks(chunks: readonly string[], path?: string): AsyncIterable<Uint8Array> {
  let isRead = false;
  const encoder = new TextEncoder();
  const iterable = {
    async *[Symbol.asyncIterator](): AsyncGenerator<Uint8Array> {
      if (isRead) {
        return;
      }
      isRead = true;
      for (const chunk of chunks) {
        await Promise.resolve();
        yield encoder.encode(chunk);
      }
    },
  };
  return path === undefined ? iterable : Object.assign(iterable, { path });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(() => {
  rmSync(fileDirectory, { recursive: true, force: true });
});

/** Writes a real file and returns its path. */
function writeUploadFile(name: string, contents: string): string {
  const path = join(fileDirectory, name);
  writeFileSync(path, contents);
  return path;
}

describe('createForm arrays (F15 contract 3, M2-Q21)', () => {
  const body = { tags: ['a', 'b'] };

  it('brackets gives tags[] twice', async () => {
    expect(describeParts(await createForm(body, client, 'brackets'))).toEqual(['tags[]=a', 'tags[]=b']);
  });

  it('repeat gives tags twice', async () => {
    expect(describeParts(await createForm(body, client, 'repeat'))).toEqual(['tags=a', 'tags=b']);
  });

  it('indices gives tags[0], tags[1]', async () => {
    expect(describeParts(await createForm(body, client, 'indices'))).toEqual(['tags[0]=a', 'tags[1]=b']);
  });

  it('comma gives one part a,b', async () => {
    expect(describeParts(await createForm(body, client, 'comma'))).toEqual(['tags=a,b']);
  });

  it('the default format is the template stand-in, brackets', async () => {
    expect(describeParts(await createForm(body, client))).toEqual(['tags[]=a', 'tags[]=b']);
  });

  it('a list of files under comma throws the client error', async () => {
    const files = { files: [new File(['x'], 'x.txt')] };

    await expect(createForm(files, client, 'comma')).rejects.toBeInstanceOf(StainlexError);
  });

  it('an object inside an array is encoded under the array name', async () => {
    const form = await createForm({ items: [{ id: 1 }] }, client, 'indices');

    expect(describeParts(form)).toEqual(['items[0][id]=1']);
  });
});

describe('createForm values (F15 contract 1, AN-M2b 2)', () => {
  it('{meta: {k: "v"}} gives meta[k]', async () => {
    expect(describeParts(await createForm({ meta: { k: 'v' } }, client))).toEqual(['meta[k]=v']);
  });

  it('scalars are text parts and undefined is skipped', async () => {
    const form = await createForm({ name: 'n', count: 2, flag: false, gone: undefined }, client);

    expect(describeParts(form)).toEqual(['name=n', 'count=2', 'flag=false']);
  });

  it('null throws TypeError', async () => {
    await expect(createForm({ note: null }, client)).rejects.toBeInstanceOf(TypeError);
  });

  it('a value that is neither scalar, object nor file throws TypeError', async () => {
    await expect(createForm({ size: 1n }, client)).rejects.toBeInstanceOf(TypeError);
  });

  it('a nameless Blob gets unknown_file and the fallback type (M2-Q19)', async () => {
    const file = requireFilePart(await createForm({ file: new Blob(['abc']) }, client), 'file');

    expect(file.name).toBe('unknown_file');
    expect(file.type).toBe('application/octet-stream');
    expect(await file.text()).toBe('abc');
  });

  it('a Response upload keeps its name and its content type', async () => {
    const response = new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });
    Object.defineProperty(response, 'url', { value: 'https://files.example.invalid/docs/report.pdf' });

    const file = requireFilePart(await createForm({ file: response }, client), 'file');

    expect(file.name).toBe('report.pdf');
    expect(file.type).toBe('application/pdf');
    expect(await file.text()).toBe('%PDF');
  });

  it('an async iterable is buffered into a File named after the last segment of its path', async () => {
    const stream = oneShotChunks(['he', 'llo'], '/tmp/uploads/greeting.txt');

    const file = requireFilePart(await createForm({ file: stream }, client), 'file');

    expect(file.name).toBe('greeting.txt');
    expect(await file.text()).toBe('hello');
  });

  it('a plain blob-like object is buffered into a File with its type (AN-M2b 3)', async () => {
    const bytes = new TextEncoder().encode('foreign');
    const shaped: BlobShaped = {
      size: bytes.byteLength,
      type: 'text/plain',
      arrayBuffer: () => Promise.resolve(bytes.slice().buffer),
      slice: () => shaped,
      text: () => Promise.resolve('foreign'),
    };

    const file = requireFilePart(await createForm({ file: shaped }, client), 'file');

    expect([file.name, file.type, await file.text()]).toEqual(['unknown_file', 'text/plain', 'foreign']);
  });

  it('a real fs.createReadStream upload is named after its file and sends its bytes', async () => {
    const path = writeUploadFile('notes.md', '# real file');

    const file = requireFilePart(await createForm({ file: createReadStream(path) }, client), 'file');

    expect([file.name, await file.text()]).toEqual(['notes.md', '# real file']);
  });

  it('a named File is sent as it is', async () => {
    const original = new File(['x'], 'x.txt', { type: 'text/plain' });

    expect(requireFilePart(await createForm({ file: original }, client), 'file')).toBe(original);
  });

  it('parts follow key order whatever order buffering finishes in', async () => {
    const slow = oneShotChunks(['a', 'b', 'c']);
    const form = await createForm({ first: slow, second: 'text' }, client);

    expect(describeParts(form)).toEqual(['first=file:unknown_file', 'second=text']);
  });
});

describe('multipartFormRequestOptions', () => {
  it('returns the options with a FormData body and sets no Content-Type', async () => {
    const options = await multipartFormRequestOptions(
      { body: { name: 'n' }, headers: { 'X-Trace': '1' } },
      client,
    );

    expect(options.body).toBeInstanceOf(FormData);
    expect(options.headers).toEqual({ 'X-Trace': '1' });
    const request = await client.buildRequest({ method: 'post', path: '/files', ...options });
    expect(request.req.headers.get('content-type')).toBeNull();
  });

  it('an async-iterable upload retried after 503 sends equal bytes twice (M2-Q20)', async () => {
    const requests: Request[] = [];
    const fetch: Fetch = (url, init) => {
      requests.push(new Request(url, init));
      const isFirst = requests.length === 1;
      return Promise.resolve(
        new Response(isFirst ? 'busy' : '{}', {
          status: isFirst ? 503 : 200,
          headers: { 'content-type': 'application/json', 'retry-after-ms': '0' },
        }),
      );
    };
    const retryingClient = client.withOptions({ fetch });

    await retryingClient.post(
      '/files',
      multipartFormRequestOptions({ body: { file: oneShotChunks(['one ', 'shot']) } }, retryingClient),
    );

    expect(requests).toHaveLength(2);
    const sent = await Promise.all(
      requests.map(async (request) => requireFilePart(await request.formData(), 'file').text()),
    );
    expect(sent).toEqual(['one shot', 'one shot']);
  });

  it('a real read-stream upload retried after 503 sends equal bytes twice (M2-Q20)', async () => {
    const path = writeUploadFile('retried.txt', 'read once');
    const requests: Request[] = [];
    const fetch: Fetch = (url, init) => {
      requests.push(new Request(url, init));
      const isFirst = requests.length === 1;
      return Promise.resolve(
        new Response('{}', {
          status: isFirst ? 503 : 200,
          headers: { 'content-type': 'application/json', 'retry-after-ms': '0' },
        }),
      );
    };
    const retryingClient = client.withOptions({ fetch });

    await retryingClient.post(
      '/files',
      multipartFormRequestOptions({ body: { file: createReadStream(path) } }, retryingClient),
    );

    const sent = await Promise.all(
      requests.map(async (request) => requireFilePart(await request.formData(), 'file').text()),
    );
    expect(sent).toEqual(['read once', 'read once']);
  });
});

/** A complete blob-like plain object, for the near-miss specs to take members away from. */
function buildBlobMembers(): Record<string, unknown> {
  return {
    size: 1,
    type: 'text/plain',
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)),
    slice: () => undefined,
    text: () => Promise.resolve('x'),
  };
}

/** A blob-like plain object without one of its members. */
function buildBlobMembersWithout(member: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(buildBlobMembers()).filter(([name]) => name !== member));
}

describe('the structural guards reject near-misses (AN-M2b 3)', () => {
  it('isResponseShaped rejects { url } with no blob(), a plain {}, and a url that is not a string', () => {
    expect(isResponseShaped({ url: 'https://files.example.invalid/a.pdf' })).toBe(false);
    expect(isResponseShaped({})).toBe(false);
    expect(isResponseShaped({ url: 1, blob: () => Promise.resolve(new Blob([])) })).toBe(false);
    expect(isResponseShaped({ url: 'u', blob: () => Promise.resolve(new Blob([])) })).toBe(true);
  });

  it.each(['size', 'type', 'arrayBuffer', 'slice', 'text'])(
    'isBlobShaped rejects a blob-like object with no %s',
    (member) => {
      expect(isBlobShaped(buildBlobMembersWithout(member))).toBe(false);
    },
  );

  it('isBlobShaped rejects a plain {} and a size that is not a number, and accepts the complete shape', () => {
    expect(isBlobShaped({})).toBe(false);
    expect(isBlobShaped({ ...buildBlobMembers(), size: '1' })).toBe(false);
    expect(isBlobShaped(buildBlobMembers())).toBe(true);
  });

  it('isFileShaped rejects a file-like object with no name or no lastModified, and a plain blob-like', () => {
    expect(isFileShaped({ ...buildBlobMembers(), lastModified: 1 })).toBe(false);
    expect(isFileShaped({ ...buildBlobMembers(), name: 'a.txt' })).toBe(false);
    expect(isFileShaped({})).toBe(false);
    expect(isFileShaped({ ...buildBlobMembers(), name: 'a.txt', lastModified: 1 })).toBe(true);
  });

  it('a form value { url } with no blob() is an object of text parts, not a file', async () => {
    const form = await createForm({ link: { url: 'https://files.example.invalid/a.pdf' } }, client);

    expect(describeParts(form)).toEqual(['link[url]=https://files.example.invalid/a.pdf']);
  });

  it('a form value that is blob-like but has no text() is an object of parts, not a file', async () => {
    const form = await createForm({ meta: { size: 1, type: 'text/plain' } }, client);

    expect(describeParts(form)).toEqual(['meta[size]=1', 'meta[type]=text/plain']);
  });
});

describe('checkFileSupport', () => {
  it('throws the client error when File is missing (Node 18)', () => {
    vi.stubGlobal('File', undefined);

    expect(() => {
      checkFileSupport();
    }).toThrow(StainlexError);
  });

  it('does nothing when File exists', () => {
    expect(() => {
      checkFileSupport();
    }).not.toThrow();
  });

  it('hypeman-ts-22f83f9d H1: says File is not defined as a global, in the reference words', () => {
    vi.stubGlobal('File', undefined);

    expect(() => {
      checkFileSupport();
    }).toThrow(/^`File` is not defined as a global, which is required for file uploads\.$/);
  });
});

describe('the form builders take the client or its fetch, as the reference does', () => {
  it('hypeman-ts-22f83f9d H1: builds a form when given a fetch, and strips an undefined array item', async () => {
    const options = await multipartFormRequestOptions({ body: { bar: [undefined, 'foo'] } }, fetch);

    expect(options.body).toBeInstanceOf(FormData);
    expect(describeParts(await createForm({ bar: [undefined, undefined] }, fetch))).toEqual([]);
    expect(describeParts(await createForm({ bar: [undefined, 'foo'] }, fetch))).toEqual(['bar[]=foo']);
  });
});
