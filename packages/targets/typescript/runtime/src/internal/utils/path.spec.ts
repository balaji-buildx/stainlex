import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { StainlexError } from '../../core/error';
import { createPathTagFunction, encodeURIPath, path } from './path';

/** A tag that leaves values unencoded, so the dot-segment check can be seen on raw `%2e`. */
const rawPath = createPathTagFunction((value) => value);

describe('encodeURIPath', () => {
  it('keeps the characters a path segment may hold and percent-encodes the rest', () => {
    expect(encodeURIPath("a-b._~!$&'()*+,;=:@")).toBe("a-b._~!$&'()*+,;=:@");
    expect(encodeURIPath('a/b c?d#e%')).toBe('a%2Fb%20c%3Fd%23e%25');
  });
});

describe('path', () => {
  it('returns a template with no values as it is', () => {
    expect(path`/v1/models`).toBe('/v1/models');
  });

  it('encodes each value as a path segment, keeping a path-safe colon', () => {
    expect(path`/v1/files/${'file 1/x'}/content`).toBe('/v1/files/file%201%2Fx/content');
    expect(path`/v1/items/${'a:b'}`).toBe('/v1/items/a:b');
  });

  it('encodes a value after a ? or # as a URI component', () => {
    expect(path`/v1/items?after=${'a:b'}`).toBe('/v1/items?after=a%3Ab');
  });

  it('accepts a number and an object with its own toString', () => {
    const named = new (class {
      toString(): string {
        return 'ok';
      }
    })();

    expect(path`/a/${1}/${named}`).toBe('/a/1/ok');
  });

  it('refuses null, undefined and a plain object, underlining each', () => {
    expect(() => rawPath`/a/${null}/b`).toThrow(
      'Path parameters result in path with invalid segments:\n' +
        'Value of type Null is not a valid path parameter\n' +
        '/a/null/b\n' +
        '   ^^^^',
    );
    expect(() => rawPath`/a/${undefined}/b`).toThrow('Value of type Undefined is not a valid path parameter');
    expect(() => rawPath`/${{}}`).toThrow('Value of type Object is not a valid path parameter');
  });

  it("judges an object from another realm by that realm's default toString", () => {
    const foreignPlain: unknown = runInNewContext('({})');
    const foreignNamed: unknown = runInNewContext('({ toString() { return "ok"; } })');

    expect(() => rawPath`/${foreignPlain}`).toThrow('Value of type Object is not a valid path parameter');
    expect(rawPath`/${foreignNamed}`).toBe('/ok');
  });

  it("writes a value as '' + value does: through Symbol.toPrimitive with the default hint", () => {
    const hinted = {
      [Symbol.toPrimitive]: (hint: string): string => hint,
      toString: (): string => 'string',
    };

    expect(rawPath`/${hinted}`).toBe('/default');
  });

  it('refuses a value that makes a . or .. segment, encoded or not', () => {
    expect(() => rawPath`/a/${'..'}/b`).toThrow(
      'Path parameters result in path with invalid segments:\n' +
        'Value ".." can\'t be safely passed as a path parameter\n' +
        '/a/../b\n' +
        '   ^^',
    );
    expect(() => rawPath`/a/${'%2E'}`).toThrow('Value "%2E" can\'t be safely passed as a path parameter');
    expect(() => path`/a/${'.'}/b`).toThrow(StainlexError);
  });

  it('allows dots that do not make a whole segment', () => {
    expect(path`/a/${'.json'}`).toBe('/a/.json');
    expect(rawPath`/a/${'x'}.${'y'}`).toBe('/a/x.y');
  });
});
