// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

import { APIResource } from '../core/resource';
import * as Core from '../core';
import { isRequestOptions } from '../internal/utils';
import { slugify } from '../lib/slugify';

/** The café ☕ resource, for widgets 🚀. */
export class Widgets extends APIResource {
  /**
   * Creates a widget — «named» 🎉.
   */
  create(body: WidgetCreateParams, options?: Core.RequestOptions): Core.APIPromise<Widget> {
    return this._client.post('/widgets', { body, ...options });
  }

  /** Retrieves a widget — by «id» 🔎. */
  retrieve(id: string, options?: Core.RequestOptions): Core.APIPromise<Widget> {
    return this._client.get(`/widgets/${id}`, options);
  }

  /** Lists widgets. */
  list(query?: WidgetListParams, options?: Core.RequestOptions): Core.APIPromise<Widget[]>;
  list(options?: Core.RequestOptions): Core.APIPromise<Widget[]>;
  list(
    query: WidgetListParams | Core.RequestOptions = {},
    options?: Core.RequestOptions,
  ): Core.APIPromise<Widget[]> {
    if (isRequestOptions(query)) {
      return this.list({}, query);
    }
    return this._client.get('/widgets', { query, ...options });
  }

  /** Custom: creates a widget whose label is slugged first 🐌. */
  createSlugged(label: string, options?: Core.RequestOptions): Core.APIPromise<Widget> {
    return this.create({ label: slugify(label) }, options);
  }
}

export interface Widget {
  id: string;

  /** When it was created. */
  created_at: string;

  /** The label, for example "Ünïcödé 🎈". */
  label: string;
}

export interface WidgetCreateParams {
  label: string;
}

export interface WidgetListParams {
  limit?: number;
}
