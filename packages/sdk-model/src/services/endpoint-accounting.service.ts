import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnosticLocation,
} from '@stainlex/diagnostics';
import type { ISpecDocument, SpecPointerService } from '@stainlex/openapi';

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
   * @param specPointerService - writes the pointer that locates each unbound operation.
   */
  constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Writes an endpoint as the config shorthand names it.
   *
   * @param httpMethod - the endpoint's HTTP method.
   * @param path - the endpoint's path template.
   * @returns `"<verb> <path>"`, for example `get /accounts/{account_id}`: the one spelling of an
   *   endpoint key, shared by the spec's endpoints and the methods bound to them.
   */
  toEndpointKey(httpMethod: HttpMethod, path: string): string {
    return `${httpMethod} ${path}`;
  }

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
          : [{ httpMethod, path, key: this.toEndpointKey(httpMethod, path), pathItem, operation }];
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
        location: this.locateEndpoint(spec, endpoint),
        target: null,
        fix: null,
      });
    }
    return configuredEndpointCount;
  }

  /**
   * Locates an endpoint in the spec and, when a transform wrote it, in the config too (F5).
   *
   * @param spec - the loaded spec.
   * @param endpoint - the endpoint.
   * @returns both halves of the location; either is `null` when it does not apply.
   */
  private locateEndpoint(spec: ISpecDocument, endpoint: IEndpoint): IDiagnosticLocation {
    const jsonPointer = this.specPointerService.format([
      'paths',
      endpoint.path,
      endpoint.httpMethod,
    ]);
    return {
      spec: spec.positions.positionOf(jsonPointer),
      config: spec.positions.configOriginOf(jsonPointer),
    };
  }
}
