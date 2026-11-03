import type { IQuerySettingsConfig } from '@stainlex/config';

import { QueryEncoding } from '../enums/query-encoding.enum.js';
import type { IQueryStyleSent } from '../interfaces/i-query-style-sent.js';

/**
 * What the SDK sends for each query encoding: an array comma separated, an object as bracketed keys
 * (Stainless's defaults, `query_settings.array_format: comma` and `nested_format: brackets`; F19).
 */
export const queryStyleSentByEncoding: ReadonlyMap<QueryEncoding, IQueryStyleSent> = new Map([
  [
    QueryEncoding.comma,
    {
      style: 'form',
      explode: false,
      description: 'the array is sent comma separated ({name}=a,b)',
      fix: 'Use style: form with explode: false, or leave style and explode out.',
    },
  ],
  [
    QueryEncoding.brackets,
    {
      style: 'deepObject',
      explode: true,
      description: 'the object is sent as one bracketed key per member ({name}[key]=value)',
      fix: 'Use style: deepObject with explode: true, or leave style and explode out.',
    },
  ],
]);

/** What the SDK sends for a query value that is neither an array nor an object. */
export const scalarQueryStyleSent: IQueryStyleSent = {
  style: 'form',
  explode: null,
  description: 'the value is sent as a plain {name}=value pair',
  fix: 'Leave style and explode out.',
};

/**
 * The styles whose OpenAPI `explode` is `true` when a parameter does not write one: `form`, and
 * `deepObject`, which OpenAPI defines only exploded.
 */
export const explodedByDefaultStyles: ReadonlySet<string> = new Set(['form', 'deepObject']);

/** The `style` OpenAPI gives a parameter that declares none, by the location it travels in. */
export const defaultStyleByLocation: ReadonlyMap<string, string> = new Map([
  ['query', 'form'],
  ['cookie', 'form'],
  ['path', 'simple'],
  ['header', 'simple'],
]);

/**
 * The `query_settings` values that are Stainless's defaults, which the SDK sends, by key. Any other
 * value is refused until M2 (F19, ruling R22).
 */
export const defaultQuerySettings: ReadonlyMap<keyof IQuerySettingsConfig, string> = new Map([
  ['array_format', 'comma'],
  ['nested_format', 'brackets'],
]);
