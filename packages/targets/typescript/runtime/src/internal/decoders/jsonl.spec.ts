import { describe, expect, it } from 'vitest';

import { StainlexError } from '../../core/error';
import { JSONLDecoder } from './jsonl';

/** Collects every item the decoder yields. */
async function collect<T>(decoder: JSONLDecoder<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of decoder) {
    items.push(item);
  }
  return items;
}

describe('JSONLDecoder', () => {
  it('JSONLDecoder yields each non-empty line', async () => {
    const response = new Response('{"n":1}\n\n{"n":2}\r\n{"n":3}');
    const decoder = JSONLDecoder.fromResponse<{ n: number }>(response, new AbortController());

    expect(await collect(decoder)).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
  });

  it('a line that is not JSON throws', async () => {
    const decoder = JSONLDecoder.fromResponse(new Response('nope\n'), new AbortController());

    await expect(collect(decoder)).rejects.toThrow(SyntaxError);
  });

  it('a response with no body aborts the request and throws', () => {
    const controller = new AbortController();

    expect(() => JSONLDecoder.fromResponse(new Response(null), controller)).toThrow(StainlexError);
    expect(controller.signal.aborted).toBe(true);
  });

  it('leaving the loop early cancels the body, which is read no further', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull(stream): void {
          stream.enqueue(new TextEncoder().encode('{"n":1}\n'));
        },
        cancel(): void {
          cancelled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const decoder = JSONLDecoder.fromResponse(new Response(body), new AbortController());

    for await (const item of decoder) {
      expect(item).toEqual({ n: 1 });
      break;
    }

    expect(cancelled).toBe(true);
  });
});
