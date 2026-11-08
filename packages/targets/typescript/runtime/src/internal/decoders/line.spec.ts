import { describe, expect, it } from 'vitest';

import { LineDecoder } from './line';

/** Decodes the chunks in order, then flushes, and returns every line seen. */
function decodeAll(chunks: ReadonlyArray<string | Uint8Array>): string[] {
  const decoder = new LineDecoder();
  return [...chunks.flatMap((chunk) => decoder.decode(chunk)), ...decoder.flush()];
}

describe('LineDecoder', () => {
  it('ends a line at LF, CR and CRLF alike', () => {
    expect(decodeAll(['a\nb\rc\r\nd\n'])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('a CRLF split across two chunks is one line end', () => {
    expect(decodeAll(['a\r', '\nb\n'])).toEqual(['a', 'b']);
  });

  it('an empty chunk between a chunk-final CR and its LF adds no line', () => {
    expect(decodeAll(['a\r', '', '\nb\n'])).toEqual(['a', 'b']);
  });

  it('two CRs in a row end two lines, the second empty', () => {
    expect(decodeAll(['a\r\rb\n'])).toEqual(['a', '', 'b']);
  });

  it('keeps a line open across chunks, and a UTF-8 character split between them', () => {
    const bytes = new TextEncoder().encode('héllo\n');
    expect(decodeAll(['ab', 'c\n', bytes.slice(0, 2), bytes.slice(2)])).toEqual(['abc', 'héllo']);
  });

  it('flush gives the unterminated last line, and nothing when the buffer is empty', () => {
    const decoder = new LineDecoder();
    expect(decoder.decode('a\nrest')).toEqual(['a']);
    expect(decoder.flush()).toEqual(['rest']);
    expect(decoder.flush()).toEqual([]);
  });

  it('skips a null chunk and reads an ArrayBuffer', () => {
    const decoder = new LineDecoder();
    expect(decoder.decode(null)).toEqual([]);
    expect(decoder.decode(new TextEncoder().encode('x\n').buffer)).toEqual(['x']);
  });
});
