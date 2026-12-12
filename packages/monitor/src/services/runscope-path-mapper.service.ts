import { JsonPathUnsupportedException } from '../exceptions/json-path-unsupported.exception.js';
import type { IImportSite } from '../interfaces/i-import-site.js';
import type { IMappedValue } from '../interfaces/i-mapped-value.js';
import type { ImportItemBuilderService } from './import-item-builder.service.js';
import type { JsonPathService } from './json-path.service.js';

/** Maps the `property` of a Runscope assertion or extraction: a JSON path or a header name. */
export class RunscopePathMapperService {
  /**
   * @param itemBuilder - builds the items.
   * @param jsonPathService - checks the path is inside the supported subset.
   */
  constructor(
    private readonly itemBuilder: ImportItemBuilderService,
    private readonly jsonPathService: JsonPathService,
  ) {}

  /**
   * Maps a `property` read from the JSON body to a JSONPath: `a.b[0]` becomes `$.a.b[0]` and an empty one `$`.
   * A rewrite counts as `exact` (design decision U-5).
   *
   * @param property - the Runscope `property`.
   * @param site - the value's site; the item points at its `property`.
   * @returns the path, or `null` with a `manual` item when it is outside the JSONPath subset.
   */
  mapJsonPath(property: string | undefined, site: IImportSite): IMappedValue<string> {
    const at = this.itemBuilder.child(site, 'property');
    const written = property ?? '';
    const path = this.toJsonPath(written);
    try {
      this.jsonPathService.parse(path);
    } catch (error) {
      if (!(error instanceof JsonPathUnsupportedException)) {
        throw error;
      }
      const reason = `The property "${written}" is outside the JSONPath subset ($, .name, ['name'], [n], [-n]).`;
      const action = 'Rewrite the assertion or extraction by hand, or read the value in a script.';
      return { value: null, items: [this.itemBuilder.manual(at, reason, action)] };
    }
    const reason =
      path === written
        ? `The property is already the JSONPath ${path}.`
        : `The property "${written}" is written as the JSONPath ${path}.`;
    return { value: path, items: [this.itemBuilder.exact(at, reason)] };
  }

  /**
   * Maps a `property` that names a response header.
   *
   * @param property - the Runscope `property`.
   * @param site - the value's site.
   * @returns the header name, or `null` with a `manual` item when there is none.
   */
  mapHeaderName(property: string | undefined, site: IImportSite): IMappedValue<string> {
    const at = this.itemBuilder.child(site, 'property');
    if (property === undefined || property === '') {
      const manual = this.itemBuilder.manual(
        at,
        'A header source has no header name.',
        'Name the header by hand.',
      );
      return { value: null, items: [manual] };
    }
    return {
      value: property,
      items: [this.itemBuilder.exact(at, `The header name "${property}" is kept.`)],
    };
  }

  private toJsonPath(property: string): string {
    if (property.startsWith('$')) {
      return property;
    }
    if (property === '') {
      return '$';
    }
    return property.startsWith('[') ? `$${property}` : `$.${property}`;
  }
}
