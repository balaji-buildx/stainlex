import { encode, is_buffer, maybe_map, has, isArray } from './utils';
import { default_format, default_formatter, formatters } from './formats';
import type { Format, NonNullableProperties, StringifyOptions } from './types';

const array_prefix_generators = {
  brackets: (prefix: PropertyKey): string => `${String(prefix)}[]`,
  comma: 'comma',
  indices: (prefix: PropertyKey, key: string): string => `${String(prefix)}[${key}]`,
  repeat: (prefix: PropertyKey): string => String(prefix),
} as const;

/** How an array's items are keyed: a key generator, or `comma`, which joins them into one value. */
type ArrayPrefixGenerator = (typeof array_prefix_generators)[keyof typeof array_prefix_generators];

/** The encoder `stringify` calls, or `null` when it encodes nothing. */
type Encoder = NonNullable<StringifyOptions['encoder']>;

/** The options `stringify` reads, every default filled in. */
type NormalizedStringifyOptions = NonNullableProperties<
  Omit<StringifyOptions, 'indices' | 'filter' | 'sort'>
> & {
  filter: StringifyOptions['filter'];
  sort: StringifyOptions['sort'];
};

/** An object read by key. */
type Indexable = Record<PropertyKey, unknown>;

/** The one key a comma-joined array is read through: the joined value itself. */
type CommaJoinedKey = { value: string | null | undefined };

/**
 * Where each object on the path to the value being encoded sits, for the cycle check: each map holds
 * its parent under `sentinel` and an object's depth under the object.
 */
type SideChannel = WeakMap<object, number | SideChannel>;

const push_to_array = function (arr: string[], value_or_array: string | string[]): void {
  if (isArray(value_or_array)) {
    Array.prototype.push.apply(arr, value_or_array);
  } else {
    arr.push(value_or_array);
  }
};

const defaults = {
  addQueryPrefix: false,
  allowDots: false,
  allowEmptyArrays: false,
  arrayFormat: 'indices',
  charset: 'utf-8',
  charsetSentinel: false,
  delimiter: '&',
  encode: true,
  encodeDotInKeys: false,
  encoder: encode,
  encodeValuesOnly: false,
  format: default_format,
  formatter: default_formatter,
  /** @deprecated */
  indices: false,
  serializeDate: (date: Date): string => Date.prototype.toISOString.call(date),
  skipNulls: false,
  strictNullHandling: false,
} satisfies StringifyOptions;

function is_non_nullish_primitive(v: unknown): v is string | number | boolean | symbol | bigint {
  return (
    typeof v === 'string' ||
    typeof v === 'number' ||
    typeof v === 'boolean' ||
    typeof v === 'symbol' ||
    typeof v === 'bigint'
  );
}

/** Narrows a value to a non-null object, which a side channel can key and `stringify` reads by key. */
const is_indexable = (value: unknown): value is Indexable => typeof value === 'object' && value !== null;

const sentinel = {};

/** The side channel one level up, or `undefined` at the top. */
const read_parent = (channel: SideChannel): SideChannel | undefined => {
  const parent = channel.get(sentinel);
  return typeof parent === 'number' ? undefined : parent;
};

function inner_stringify(
  object: unknown,
  prefix: PropertyKey,
  generateArrayPrefix: ArrayPrefixGenerator,
  commaRoundTrip: boolean,
  allowEmptyArrays: boolean,
  strictNullHandling: boolean,
  skipNulls: boolean,
  encodeDotInKeys: boolean,
  encoder: Encoder | null,
  filter: StringifyOptions['filter'],
  sort: StringifyOptions['sort'],
  allowDots: boolean,
  serializeDate: (d: Date) => string,
  format: Format,
  formatter: (str: PropertyKey) => string,
  encodeValuesOnly: boolean,
  charset: string,
  sideChannel: SideChannel,
): string | string[] {
  let obj = object;

  let tmp_sc = read_parent(sideChannel);
  let step = 0;
  let find_flag = false;
  while (tmp_sc !== undefined && !find_flag) {
    // Where object last appeared in the ref tree
    const pos = is_indexable(object) ? tmp_sc.get(object) : undefined;
    step += 1;
    if (typeof pos !== 'undefined') {
      if (pos === step) {
        throw new RangeError('Cyclic object value');
      } else {
        find_flag = true; // Break while
      }
    }
    if (typeof tmp_sc.get(sentinel) === 'undefined') {
      step = 0;
    }
    tmp_sc = read_parent(tmp_sc);
  }

  if (typeof filter === 'function') {
    obj = filter(prefix, obj);
  } else if (obj instanceof Date) {
    obj = serializeDate(obj);
  } else if (generateArrayPrefix === 'comma' && isArray(obj)) {
    obj = maybe_map(obj, function (value) {
      if (value instanceof Date) {
        return serializeDate(value);
      }
      return value;
    });
  }

  if (obj === null) {
    if (strictNullHandling) {
      return encoder !== null && !encodeValuesOnly ?
          encoder(prefix, defaults.encoder, charset, 'key', format)
        : String(prefix);
    }

    obj = '';
  }

  if (is_non_nullish_primitive(obj) || is_buffer(obj)) {
    if (encoder !== null) {
      const key_value = encodeValuesOnly ? prefix : encoder(prefix, defaults.encoder, charset, 'key', format);
      return [
        `${formatter(key_value)}=${formatter(encoder(obj, defaults.encoder, charset, 'value', format))}`,
      ];
    }
    return [`${formatter(prefix)}=${formatter(String(obj))}`];
  }

  const values: string[] = [];

  if (!is_indexable(obj)) {
    return values;
  }

  let obj_keys: ReadonlyArray<PropertyKey | CommaJoinedKey>;
  if (generateArrayPrefix === 'comma' && isArray(obj)) {
    // we need to join elements in
    let items: unknown[] = obj;
    if (encodeValuesOnly && encoder !== null) {
      // As in qs, each item is encoded with the item alone as the argument.
      const encode_item = encoder as (str: unknown) => string;
      items = Array.from(items, (item) => encode_item(item));
    }
    const joined = items.join(',');
    obj_keys = [
      {
        value:
          items.length > 0 ?
            joined === '' ?
              null
            : joined
          : undefined,
      },
    ];
  } else if (isArray(filter)) {
    obj_keys = filter;
  } else {
    const keys = Object.keys(obj);
    obj_keys = typeof sort === 'function' ? keys.sort(sort) : keys;
  }

  const encoded_prefix = encodeDotInKeys ? String(prefix).replace(/\./g, '%2E') : String(prefix);

  const adjusted_prefix =
    commaRoundTrip && isArray(obj) && obj.length === 1 ? `${encoded_prefix}[]` : encoded_prefix;

  if (allowEmptyArrays && isArray(obj) && obj.length === 0) {
    return `${adjusted_prefix}[]`;
  }

  for (const key of obj_keys) {
    const value = typeof key === 'object' ? key.value : obj[key];

    if (skipNulls && value === null) {
      continue;
    }

    const plain_key = typeof key === 'object' ? '' : String(key);
    const encoded_key = allowDots && encodeDotInKeys ? plain_key.replace(/\./g, '%2E') : plain_key;
    const key_prefix =
      isArray(obj) ?
        typeof generateArrayPrefix === 'function' ?
          generateArrayPrefix(adjusted_prefix, encoded_key)
        : adjusted_prefix
      : adjusted_prefix + (allowDots ? `.${encoded_key}` : `[${encoded_key}]`);

    if (is_indexable(object)) {
      sideChannel.set(object, step);
    }
    const valueSideChannel: SideChannel = new WeakMap();
    valueSideChannel.set(sentinel, sideChannel);
    push_to_array(
      values,
      inner_stringify(
        value,
        key_prefix,
        generateArrayPrefix,
        commaRoundTrip,
        allowEmptyArrays,
        strictNullHandling,
        skipNulls,
        encodeDotInKeys,
        generateArrayPrefix === 'comma' && encodeValuesOnly && isArray(obj) ? null : encoder,
        filter,
        sort,
        allowDots,
        serializeDate,
        format,
        formatter,
        encodeValuesOnly,
        charset,
        valueSideChannel,
      ),
    );
  }

  return values;
}

function normalize_stringify_options(opts: StringifyOptions = defaults): NormalizedStringifyOptions {
  if (typeof opts.allowEmptyArrays !== 'undefined' && typeof opts.allowEmptyArrays !== 'boolean') {
    throw new TypeError('`allowEmptyArrays` option can only be `true` or `false`, when provided');
  }

  if (typeof opts.encodeDotInKeys !== 'undefined' && typeof opts.encodeDotInKeys !== 'boolean') {
    throw new TypeError('`encodeDotInKeys` option can only be `true` or `false`, when provided');
  }

  // Read as `unknown`: a caller without the types can pass any value, which is refused here.
  const requested_encoder: unknown = opts.encoder;
  if (
    requested_encoder !== null &&
    typeof requested_encoder !== 'undefined' &&
    typeof requested_encoder !== 'function'
  ) {
    throw new TypeError('Encoder has to be a function.');
  }

  const charset = opts.charset ?? defaults.charset;
  const requested_charset: unknown = opts.charset;
  if (
    typeof requested_charset !== 'undefined' &&
    requested_charset !== 'utf-8' &&
    requested_charset !== 'iso-8859-1'
  ) {
    throw new TypeError('The charset option must be either utf-8, iso-8859-1, or undefined');
  }

  let format = default_format;
  if (typeof opts.format !== 'undefined') {
    if (!has(formatters, opts.format)) {
      throw new TypeError('Unknown format option provided.');
    }
    format = opts.format;
  }
  const formatter = formatters[format];

  let filter: StringifyOptions['filter'];
  if (typeof opts.filter === 'function' || isArray(opts.filter)) {
    filter = opts.filter;
  }

  let arrayFormat: NonNullable<StringifyOptions['arrayFormat']>;
  if (opts.arrayFormat !== undefined && opts.arrayFormat in array_prefix_generators) {
    arrayFormat = opts.arrayFormat;
  } else if ('indices' in opts) {
    arrayFormat = opts.indices ? 'indices' : 'repeat';
  } else {
    arrayFormat = defaults.arrayFormat;
  }

  if ('commaRoundTrip' in opts && typeof opts.commaRoundTrip !== 'boolean') {
    throw new TypeError('`commaRoundTrip` must be a boolean, or absent');
  }

  const allowDots =
    typeof opts.allowDots === 'undefined' ?
      opts.encodeDotInKeys === true ?
        true
      : defaults.allowDots
    : Boolean(opts.allowDots);

  return {
    addQueryPrefix: typeof opts.addQueryPrefix === 'boolean' ? opts.addQueryPrefix : defaults.addQueryPrefix,
    allowDots,
    allowEmptyArrays:
      typeof opts.allowEmptyArrays === 'boolean' ? opts.allowEmptyArrays : defaults.allowEmptyArrays,
    arrayFormat,
    charset,
    charsetSentinel:
      typeof opts.charsetSentinel === 'boolean' ? opts.charsetSentinel : defaults.charsetSentinel,
    commaRoundTrip: Boolean(opts.commaRoundTrip),
    delimiter: typeof opts.delimiter === 'undefined' ? defaults.delimiter : opts.delimiter,
    encode: typeof opts.encode === 'boolean' ? opts.encode : defaults.encode,
    encodeDotInKeys:
      typeof opts.encodeDotInKeys === 'boolean' ? opts.encodeDotInKeys : defaults.encodeDotInKeys,
    encoder: typeof opts.encoder === 'function' ? opts.encoder : defaults.encoder,
    encodeValuesOnly:
      typeof opts.encodeValuesOnly === 'boolean' ? opts.encodeValuesOnly : defaults.encodeValuesOnly,
    filter,
    format,
    formatter,
    serializeDate: typeof opts.serializeDate === 'function' ? opts.serializeDate : defaults.serializeDate,
    skipNulls: typeof opts.skipNulls === 'boolean' ? opts.skipNulls : defaults.skipNulls,
    sort: typeof opts.sort === 'function' ? opts.sort : null,
    strictNullHandling:
      typeof opts.strictNullHandling === 'boolean' ? opts.strictNullHandling : defaults.strictNullHandling,
  };
}

export function stringify(object: any, opts: StringifyOptions = {}): string {
  let obj: unknown = object;
  const options = normalize_stringify_options(opts);

  let obj_keys: PropertyKey[] | undefined;

  if (typeof options.filter === 'function') {
    obj = options.filter('', obj);
  } else if (isArray(options.filter)) {
    obj_keys = options.filter;
  }

  const keys: string[] = [];

  if (!is_indexable(obj)) {
    return '';
  }

  const generateArrayPrefix = array_prefix_generators[options.arrayFormat];
  const commaRoundTrip = generateArrayPrefix === 'comma' && options.commaRoundTrip;

  obj_keys ??= Object.keys(obj);

  if (typeof options.sort === 'function') {
    obj_keys.sort(options.sort);
  }

  const sideChannel: SideChannel = new WeakMap();
  for (const key of obj_keys) {
    if (options.skipNulls && obj[key] === null) {
      continue;
    }
    push_to_array(
      keys,
      inner_stringify(
        obj[key],
        key,
        generateArrayPrefix,
        commaRoundTrip,
        options.allowEmptyArrays,
        options.strictNullHandling,
        options.skipNulls,
        options.encodeDotInKeys,
        options.encode ? options.encoder : null,
        options.filter,
        options.sort,
        options.allowDots,
        options.serializeDate,
        options.format,
        options.formatter,
        options.encodeValuesOnly,
        options.charset,
        sideChannel,
      ),
    );
  }

  const joined = keys.join(options.delimiter);
  let prefix = options.addQueryPrefix ? '?' : '';

  if (options.charsetSentinel) {
    if (options.charset === 'iso-8859-1') {
      // encodeURIComponent('&#10003;'), the "numeric entity" representation of a checkmark
      prefix += 'utf8=%26%2310003%3B&';
    } else {
      // encodeURIComponent('✓')
      prefix += 'utf8=%E2%9C%93&';
    }
  }

  return joined.length > 0 ? prefix + joined : '';
}
