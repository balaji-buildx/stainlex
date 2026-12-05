import { RFC1738 } from './formats';
import type { DefaultEncoder, Format } from './types';

/** An object read and written by key. */
type Indexable = Record<PropertyKey, unknown>;

/** One property of an object that `compact` revisits. */
type CompactQueueItem = { obj: Indexable; prop: string };

/** The options `merge` reads. */
type MergeOptions = { plainObjects?: boolean; allowPrototypes?: boolean };

/**
 * Narrows a value to an array. qs's own copy of the SDK's `isArray`, so `internal/qs` reads nothing
 * from the rest of the runtime.
 */
export const isArray = (value: unknown): value is unknown[] => Array.isArray(value);

/** Narrows a value to a non-null object, which qs reads and writes by key. */
const is_indexable = (value: unknown): value is Indexable => typeof value === 'object' && value !== null;

/** Whether an object has a property of its own, read without its own `hasOwnProperty`. */
export const has = (obj: object, key: PropertyKey): boolean => Object.prototype.hasOwnProperty.call(obj, key);

const hex_table: readonly string[] = /* @__PURE__ */ ((): string[] => {
  const array: string[] = [];
  for (let i = 0; i < 256; ++i) {
    array.push(`%${((i < 16 ? '0' : '') + i.toString(16)).toUpperCase()}`);
  }

  return array;
})();

/** The percent-encoding of one byte. */
const hex = (byte: number): string => hex_table[byte] ?? '';

function compact_queue(queue: CompactQueueItem[]): void {
  while (queue.length > 1) {
    const item = queue.pop();
    if (item === undefined) continue;

    const obj = item.obj[item.prop];

    if (isArray(obj)) {
      item.obj[item.prop] = obj.filter((value) => typeof value !== 'undefined');
    }
  }
}

function array_to_object(source: readonly unknown[], options: MergeOptions): Indexable {
  const obj: Indexable = options.plainObjects === true ? (Object.create(null) as Indexable) : {};
  source.forEach((value, i) => {
    if (typeof value !== 'undefined') {
      obj[i] = value;
    }
  });

  return obj;
}

/**
 * The key a value names when it is used as one, as `target[value]` reads it: a function by its
 * source text, a boolean or a bigint by its text.
 */
const to_property_key = (value: unknown): PropertyKey => {
  if (typeof value === 'symbol' || typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (typeof value === 'function') {
    return Function.prototype.toString.call(value);
  }
  return typeof value === 'boolean' || typeof value === 'bigint' ? String(value) : '';
};

export function merge(target: any, source: any, options: MergeOptions = {}): any {
  const into: unknown = target;
  const from: unknown = source;
  if (Boolean(from) === false) {
    return into;
  }

  if (!is_indexable(from)) {
    if (isArray(into)) {
      into.push(from);
    } else if (is_indexable(into)) {
      const key = to_property_key(from);
      if (options.plainObjects === true || options.allowPrototypes === true || !has(Object.prototype, key)) {
        into[key] = true;
      }
    } else {
      return [into, from];
    }

    return into;
  }

  if (!is_indexable(into)) {
    const head: unknown[] = [into];
    return head.concat(from);
  }

  let mergeTarget = into;
  if (isArray(into) && !isArray(from)) {
    mergeTarget = array_to_object(into, options);
  }

  if (isArray(into) && isArray(from)) {
    from.forEach((item, i) => {
      if (has(into, i)) {
        const targetItem = into[i];
        if (is_indexable(targetItem) && is_indexable(item)) {
          into[i] = merge(targetItem, item, options);
        } else {
          into.push(item);
        }
      } else {
        into[i] = item;
      }
    });
    return into;
  }

  return Object.keys(from).reduce((acc, key) => {
    const value = from[key];

    if (has(acc, key)) {
      acc[key] = merge(acc[key], value, options);
    } else {
      acc[key] = value;
    }
    return acc;
  }, mergeTarget);
}

export function assign_single_source(target: any, source: any): any {
  const into: unknown = target;
  const from: unknown = source;
  if (!is_indexable(into) || !is_indexable(from)) {
    return into;
  }
  return Object.keys(from).reduce((acc, key) => {
    acc[key] = from[key];
    return acc;
  }, into);
}

export function decode(str: string, _: any, charset: string): string {
  const strWithoutPlus = str.replace(/\+/g, ' ');
  if (charset === 'iso-8859-1') {
    // unescape never throws, no try...catch needed:
    return strWithoutPlus.replace(/%[0-9a-f]{2}/gi, unescape);
  }
  // utf-8
  try {
    return decodeURIComponent(strWithoutPlus);
  } catch {
    return strWithoutPlus;
  }
}

const limit = 1024;

/** Whether a value has a `length` of 0, which `encode` returns as it came. */
const has_zero_length = (value: unknown): boolean =>
  (typeof value === 'object' && value !== null) || typeof value === 'function' ?
    Reflect.get(value, 'length') === 0
  : typeof value === 'string' && value.length === 0;

export const encode: (
  str: any,
  defaultEncoder?: DefaultEncoder,
  charset?: string,
  type?: 'key' | 'value',
  format?: Format,
) => string = (str, _defaultEncoder, charset, _kind, format) => {
  // This code was originally written by Brian White for the io.js core querystring library.
  // It has been adapted here for stricter adherence to RFC 3986
  const input: unknown = str;
  if (has_zero_length(input)) {
    return String(input);
  }

  const string =
    typeof input === 'symbol' ? Symbol.prototype.toString.call(input)
    : typeof input === 'string' ? input
    : String(input);

  if (charset === 'iso-8859-1') {
    return escape(string).replace(/%u[0-9a-f]{4}/gi, function ($0) {
      return `%26%23${parseInt($0.slice(2), 16)}%3B`;
    });
  }

  let out = '';
  for (let j = 0; j < string.length; j += limit) {
    const segment = string.length >= limit ? string.slice(j, j + limit) : string;
    const arr: string[] = [];

    for (let i = 0; i < segment.length; ++i) {
      let c = segment.charCodeAt(i);
      if (
        c === 0x2d || // -
        c === 0x2e || // .
        c === 0x5f || // _
        c === 0x7e || // ~
        (c >= 0x30 && c <= 0x39) || // 0-9
        (c >= 0x41 && c <= 0x5a) || // a-z
        (c >= 0x61 && c <= 0x7a) || // A-Z
        (format === RFC1738 && (c === 0x28 || c === 0x29)) // ( )
      ) {
        arr[arr.length] = segment.charAt(i);
        continue;
      }

      if (c < 0x80) {
        arr[arr.length] = hex(c);
        continue;
      }

      if (c < 0x800) {
        arr[arr.length] = hex(0xc0 | (c >> 6)) + hex(0x80 | (c & 0x3f));
        continue;
      }

      if (c < 0xd800 || c >= 0xe000) {
        arr[arr.length] = hex(0xe0 | (c >> 12)) + hex(0x80 | ((c >> 6) & 0x3f)) + hex(0x80 | (c & 0x3f));
        continue;
      }

      i += 1;
      c = 0x10000 + (((c & 0x3ff) << 10) | (segment.charCodeAt(i) & 0x3ff));

      arr[arr.length] =
        hex(0xf0 | (c >> 18)) +
        hex(0x80 | ((c >> 12) & 0x3f)) +
        hex(0x80 | ((c >> 6) & 0x3f)) +
        hex(0x80 | (c & 0x3f));
    }

    out += arr.join('');
  }

  return out;
};

export function compact(value: any): any {
  const queue: CompactQueueItem[] = [{ obj: { o: value }, prop: 'o' }];
  const refs: unknown[] = [];

  for (const item of queue) {
    const obj = item.obj[item.prop];
    if (!is_indexable(obj)) continue;

    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (typeof val === 'object' && val !== null && !refs.includes(val)) {
        queue.push({ obj, prop: key });
        refs.push(val);
      }
    }
  }

  compact_queue(queue);

  return value;
}

export function is_regexp(obj: any): boolean {
  return Object.prototype.toString.call(obj) === '[object RegExp]';
}

export function is_buffer(obj: any): boolean {
  const value: unknown = obj;
  if (!is_indexable(value)) {
    return false;
  }

  const constructor: unknown = value.constructor;
  if (typeof constructor !== 'function') {
    return false;
  }
  const isBuffer: unknown = Reflect.get(constructor, 'isBuffer');
  return typeof isBuffer === 'function' && Boolean(Reflect.apply(isBuffer, constructor, [value]));
}

export function combine(a: any, b: any): unknown[] {
  const first: unknown = a;
  const second: unknown = b;
  const head: unknown[] = [];
  return head.concat(first, second);
}

/** Narrows a value or an array of them to the array. */
const is_array_of = <T>(value: T[] | T): value is T[] => Array.isArray(value);

export function maybe_map<T>(val: T[] | T, fn: (v: T) => T): T[] | T {
  if (is_array_of(val)) {
    return Array.from(val, (item) => fn(item));
  }
  return fn(val);
}
