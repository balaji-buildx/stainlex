import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { ISpecDocument } from '@stainlex/openapi';

import { HttpMethod } from '../enums/http-method.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';

/**
 * Accounts for every spec endpoint: each is bound to a method, or is reported as not configured
 * (F6, endpoint accounting).
 *
 * @remarks
 * M0 has two of F6's three states. `unspecified_endpoints` is not honoured yet (the report flags
 * it), so nothing is deliberately excluded and `Endpoint/IsIgnored` and
 * `Endpoint/BothSpecifiedAndUnspecified` are never raised here.
 */
export class EndpointAccountingService {
  /**
   * Lists every endpoint of a spec.
   *
   * @param spec - the loaded spec.
   * @returns the endpoints, by path in the spec's order and then by method in `HttpMethod` order.
   *   Path keys always begin `/`, so they are never integer-like and the object keeps their order.
   */
  listEndpoints(spec: ISpecDocument): IEndpoint[] {
    return Object.entries(spec.document.paths ?? {}).flatMap(([path, pathItem]) =>
      Object.values(HttpMethod).flatMap((httpMethod) => {
        const operation = pathItem[httpMethod];
        return operation === undefined
          ? []
          : [{ httpMethod, path, key: `${httpMethod} ${path}`, pathItem, operation }];
      }),
    );
  }

  /**
   * Reports every endpoint no method is bound to, and counts the rest.
   *
   * @param spec - the spec the endpoints came from, for the findings' positions.
   * @param endpoints - every endpoint of the spec, as `listEndpoints` lists them.
   * @param boundEndpointKeys - the `"<verb> <path>"` of each endpoint a method is bound to.
   * @param collector - receives one `Endpoint/NotConfigured` note per unbound endpoint.
   * @returns how many endpoints are bound, for `configured_endpoints` in `.stats.yml`.
   */
  reportNotConfigured(
    spec: ISpecDocument,
    endpoints: readonly IEndpoint[],
    boundEndpointKeys: ReadonlySet<string>,
    collector: DiagnosticCollector,
  ): number {
    let configuredEndpointCount = 0;
    for (const endpoint of endpoints) {
      if (boundEndpointKeys.has(endpoint.key)) {
        configuredEndpointCount += 1;
        continue;
      }
      collector.add({
        code: 'Endpoint/NotConfigured',
        severity: DiagnosticSeverity.note,
        message: `${endpoint.key} is not bound to any method in the config, so no code is generated for it.`,
        location: { spec: spec.positions.positionOf(this.toJsonPointer(endpoint)), config: null },
        target: null,
        fix: null,
      });
    }
    return configuredEndpointCount;
  }

  /**
   * Writes the RFC 6901 pointer of an operation, escaping `~` and `/` in the path.
   */
  private toJsonPointer(endpoint: IEndpoint): string {
    const escapedPath = endpoint.path.replaceAll('~', '~0').replaceAll('/', '~1');
    return `/paths/${escapedPath}/${endpoint.httpMethod}`;
  }
}
