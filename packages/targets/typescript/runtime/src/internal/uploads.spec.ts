import { createReadStream, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

import { BaseStainlexClient, type Fetch } from '../client-base';
import { StainlexError } from '../core/error';
import { checkFileSupport, createForm, multipartFormRequestOptions, type BlobShaped } from './uploads';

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
    expect(describeParts(await createForm(body, 'brackets'))).toEqual(['tags[]=a', 'tags[]=b']);
  });

  it('repeat gives tags twice', async () => {
    expect(describeParts(await createForm(body, 'repeat'))).toEqual(['tags=a', 'tags=b']);
  });

  it('indices gives tags[0], tags[1]', async () => {
    expect(describeParts(await createForm(body, 'indices'))).toEqual(['tags[0]=a', 'tags[1]=b']);
  });

  it('comma gives one part a,b', async () => {
    expect(describeParts(await createForm(body, 'comma'))).toEqual(['tags=a,b']);
  });

  it('the default format is the template stand-in, brackets', async () => {
    expect(describeParts(await createForm(body))).toEqual(['tags[]=a', 'tags[]=b']);
  });

  it('a list of files under comma throws the client error', async () => {
    const files = { files: [new File(['x'], 'x.txt')] };

    await expect(createForm(files, 'comma')).rejects.toBeInstanceOf(StainlexError);
  });

  it('an object inside an array is encoded under the array name', async () => {
    const form = await createForm({ items: [{ id: 1 }] }, 'indices');

    expect(describeParts(form)).toEqual(['items[0][id]=1']);
  });
});

describe('createForm values (F15 contract 1, AN-M2b 2)', () => {
  it('{meta: {k: "v"}} gives meta[k]', async () => {
    expect(describeParts(await createForm({ meta: { k: 'v' } }))).toEqual(['meta[k]=v']);
  });

  it('scalars are text parts and undefined is skipped', async () => {
    const form = await createForm({ name: 'n', count: 2, flag: false, gone: undefined });

    expect(describeParts(form)).toEqual(['name=n', 'count=2', 'flag=false']);
  });

  it('null throws TypeError', async () => {
    await expect(createForm({ note: null })).rejects.toBeInstanceOf(TypeError);
  });

  it('a value that is neither scalar, object nor file throws TypeError', async () => {
    await expect(createForm({ size: 1n })).rejects.toBeInstanceOf(TypeError);
  });

  it('a nameless Blob gets unknown_file and the fallback type (M2-Q19)', async () => {
    const file = requireFilePart(await createForm({ file: new Blob(['abc']) }), 'file');

    expect(file.name).toBe('unknown_file');
    expect(file.type).toBe('application/octet-stream');
    expect(await file.text()).toBe('abc');
  });

  it('a Response upload keeps its name and its content type', async () => {
    const response = new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });
    Object.defineProperty(response, 'url', { value: 'https://files.example.invalid/docs/report.pdf' });

    const file = requireFilePart(await createForm({ file: response }), 'file');

    expect(file.name).toBe('report.pdf');
    expect(file.type).toBe('application/pdf');
    expect(await file.text()).toBe('%PDF');
  });

  it('an async iterable is buffered into a File named after the last segment of its path', async () => {
    const stream = oneShotChunks(['he', 'llo'], '/tmp/uploads/greeting.txt');

    const file = requireFilePart(await createForm({ file: stream }), 'file');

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

    const file = requireFilePart(await createForm({ file: shaped }), 'file');

    expect([file.name, file.type, await file.text()]).toEqual(['unknown_file', 'text/plain', 'foreign']);
  });

  it('a real fs.createReadStream upload is named after its file and sends its bytes', async () => {
    const path = writeUploadFile('notes.md', '# real file');

    const file = requireFilePart(await createForm({ file: createReadStream(path) }), 'file');

    expect([file.name, await file.text()]).toEqual(['notes.md', '# real file']);
  });

  it('a named File is sent as it is', async () => {
    const original = new File(['x'], 'x.txt', { type: 'text/plain' });

    expect(requireFilePart(await createForm({ file: original }), 'file')).toBe(original);
  });

  it('parts follow key order whatever order buffering finishes in', async () => {
    const slow = oneShotChunks(['a', 'b', 'c']);
    const form = await createForm({ first: slow, second: 'text' });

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
});
