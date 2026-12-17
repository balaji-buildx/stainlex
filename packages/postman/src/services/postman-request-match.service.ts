import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import type { JsonValue } from '@stainlex/config';
import type { IMethodModel } from '@stainlex/sdk-model';

import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { TPostmanItem } from '../interfaces/i-postman-folder.js';
import type { IPostmanMethodEntry } from '../interfaces/i-postman-method-entry.js';
import type { IPostmanRequest } from '../interfaces/i-postman-request.js';
import type { IPostmanRequestItem } from '../interfaces/i-postman-request-item.js';
import type {
  IPostmanRequestPairing,
  IPostmanRequestPairingResult,
} from '../interfaces/i-postman-request-pairing.js';

/** The `:name` form the converter writes for a path parameter. */
const colonSegmentPattern = /^:(.+)$/u;

/** The scheme and host of a URL written as text, or a leading `{{variable}}` host. */
const urlHostPattern = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/]*|\{\{[^}]*\}\})/iu;

/**
 * Keys converter requests and SDK methods the same way and pairs them (F49 design §3.4).
 */
export class PostmanRequestMatchService {
  /**
   * Keys a converter request by its verb and path, ignoring its host, so an operation with its own server still
   * matches.
   *
   * @param request - the converter's request.
   * @returns `<VERB> <path>` with each `:name` segment written back as `{name}`: `GET /cards/{card_id}`.
   */
  toRequestKey(request: IPostmanRequest): string {
    const path = this.listPathSegments(request)
      .map((segment) => segment.replace(colonSegmentPattern, '{$1}'))
      .join('/');
    return `${(request.method ?? '').toUpperCase()} /${path}`;
  }

  /**
   * Keys an SDK method by its verb and path template.
   *
   * @param method - the method.
   * @returns `<VERB> <path>`, for example `GET /cards/{card_id}`.
   */
  toMethodKey(method: IMethodModel): string {
    return `${method.httpMethod.toUpperCase()} ${method.path}`;
  }

  /**
   * Pairs each converter request with the kept methods on its endpoint.
   *
   * @param converted - the converter's collection.
   * @param entries - the kept methods in walk order, from `PostmanMethodIndexService`.
   * @returns the pairings in walk order, the requests and methods left over, and a Warning for each of those.
   */
  pairRequests(
    converted: IPostmanCollection,
    entries: readonly IPostmanMethodEntry[],
  ): IPostmanRequestPairingResult {
    const entriesByKey = new Map<string, IPostmanMethodEntry[]>();
    for (const entry of entries) {
      entriesByKey.set(entry.key, [...(entriesByKey.get(entry.key) ?? []), entry]);
    }
    const requestsByKey = new Map<string, IPostmanRequestItem>();
    const unmatchedRequests: IPostmanRequestItem[] = [];
    for (const item of this.listRequestItems(converted.item)) {
      const key = typeof item.request === 'string' ? null : this.toRequestKey(item.request);
      if (key === null || !entriesByKey.has(key) || requestsByKey.has(key)) {
        unmatchedRequests.push(item);
      } else {
        requestsByKey.set(key, item);
      }
    }
    const pairings = [...entriesByKey].flatMap(([key, keyEntries]): IPostmanRequestPairing[] => {
      const request = requestsByKey.get(key);
      return request === undefined ? [] : [{ request, entries: keyEntries }];
    });
    const unconvertedMethods = entries.filter(({ key }) => !requestsByKey.has(key));
    return {
      pairings,
      unmatchedRequests,
      unconvertedMethods,
      diagnostics: [
        ...unmatchedRequests.map((item) =>
          this.buildWarning(
            'Postman/RequestUnmatched',
            `The converter request "${item.name ?? ''}" matches no SDK method.`,
          ),
        ),
        ...unconvertedMethods.map(({ methodPath, key }) =>
          this.buildWarning(
            'Postman/MethodNotConverted',
            `The SDK method ${methodPath} (${key}) has no converter request.`,
          ),
        ),
      ],
    };
  }

  private buildWarning(code: string, message: string): IDiagnostic {
    return {
      code,
      severity: DiagnosticSeverity.warning,
      message,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
  }

  private listRequestItems(items: readonly TPostmanItem[]): IPostmanRequestItem[] {
    return items.flatMap((item) => ('item' in item ? this.listRequestItems(item.item) : [item]));
  }

  private listPathSegments(request: IPostmanRequest): string[] {
    const { url } = request;
    if (typeof url === 'string') {
      const [withoutQuery = ''] = url.split(/[?#]/u);
      return withoutQuery
        .replace(urlHostPattern, '')
        .split('/')
        .filter((segment) => segment !== '');
    }
    const path = url?.path;
    if (!Array.isArray(path)) {
      return [];
    }
    const segments: readonly JsonValue[] = path;
    return segments.flatMap((segment) => {
      if (typeof segment === 'string') {
        return [segment];
      }
      const value =
        typeof segment === 'object' && segment !== null
          ? Object.entries(segment).find(([name]) => name === 'value')?.[1]
          : undefined;
      return typeof value === 'string' ? [value] : [];
    });
  }
}
