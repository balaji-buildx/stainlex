import type { IJsonObject, IReadmeExampleRequestConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IReadmeExampleModel } from '../interfaces/i-readme-example-model.js';
import type { IReadmeExampleTarget } from '../interfaces/i-readme-example-target.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';

/** An example request's endpoint: a verb, whitespace, then the path template. */
const endpointPattern = /^(\S+)\s+(\S+)$/;

/** The config keys of the README example slots this build reads (F34). */
const exampleSlotTokens = ['readme', 'example_requests'];

/** The one slot M1a reads; every other is reported as not yet honoured by the config report. */
const defaultSlotName = 'default';

/**
 * Resolves the config's README example requests to the SDK methods they call, so `lint` reports an
 * example that does not fit the SDK, as `build` does (F34, G47-I3).
 *
 * @remarks
 * - An endpoint that is not `"<verb> <path>"` of a configured method is
 *   `ReadmeExample/EndpointNotConfigured` (Error), and the README has no example call.
 * - A param the method does not take is `ReadmeExample/UnknownProperty` (Note) and left out of the
 *   call, which still compiles (UNCONFIRMED, D38: what Stainless writes is undocumented).
 * - A positional or required param the example leaves out is `ReadmeExample/MissingParam` (Note),
 *   and the example is left out, because a call without it would not compile (UNCONFIRMED, D38).
 * - The methods are searched depth first through the resources in config order, then the client's
 *   own; of a method and its aliases, which share the endpoint, the method itself is chosen. The SDK
 *   model is language-neutral, so a target that leaves the method out reports that itself.
 */
export class ReadmeExampleService {
  /**
   * @param keyPathService - writes the key paths that locate the findings.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Resolves every README example request the config sets.
   *
   * @param resources - the SDK model's resources.
   * @param clientMethods - the client's own methods.
   * @param context - the config and the collector.
   * @returns the examples that fit, in slot order.
   */
  resolveReadmeExamples(
    resources: readonly IResourceModel[],
    clientMethods: readonly IMethodModel[],
    context: IModelDeclarationContext,
  ): IReadmeExampleModel[] {
    const request = context.config.readme?.example_requests?.default;
    if (request === undefined) {
      return [];
    }
    const target = this.findTarget(
      this.toEndpointKey(request.endpoint),
      resources,
      clientMethods,
      [],
    );
    if (target === null) {
      this.report(context, 'ReadmeExample/EndpointNotConfigured', ['endpoint'], {
        severity: DiagnosticSeverity.error,
        message: `The README example endpoint '${request.endpoint}' is not a configured method, so the README has no example call.`,
        fix: "Write it as '<verb> <path>' exactly as a method under resources binds it.",
      });
      return [];
    }
    const params = this.keepKnownParams(request, target.method, context);
    return this.hasEveryNeededParam(params, target.method, context)
      ? [
          {
            name: defaultSlotName,
            resourcePath: target.resourcePath,
            methodName: target.method.name,
            params,
          },
        ]
      : [];
  }

  /**
   * Writes an example's endpoint as `"<lowercase verb> <path>"`, the spelling a method's verb and
   * path make; a malformed one matches no method.
   */
  private toEndpointKey(endpoint: string): string {
    const [, verb = '', path = ''] = endpointPattern.exec(endpoint.trim()) ?? [];
    return `${verb.toLowerCase()} ${path}`;
  }

  /**
   * Finds the method an endpoint is bound to, depth first through the resources, then among the
   * client's own methods.
   *
   * @param endpointKey - the endpoint as `"<lowercase verb> <path>"`.
   */
  private findTarget(
    endpointKey: string,
    resources: readonly IResourceModel[],
    methods: readonly IMethodModel[],
    resourcePath: readonly string[],
  ): IReadmeExampleTarget | null {
    for (const resource of resources) {
      const found = this.findTarget(endpointKey, resource.subresources, resource.methods, [
        ...resourcePath,
        resource.name,
      ]);
      if (found !== null) {
        return found;
      }
    }
    const matches = methods.filter(
      ({ httpMethod, path }) => `${httpMethod.toString()} ${path}` === endpointKey,
    );
    const method = matches.find(({ aliasOf }) => aliasOf === null) ?? matches.at(0);
    return method === undefined ? null : { resourcePath, method };
  }

  /** Keeps the params the method takes, reporting each other one. */
  private keepKnownParams(
    request: IReadmeExampleRequestConfig,
    method: IMethodModel,
    context: IModelDeclarationContext,
  ): IJsonObject {
    const known = new Set(method.parameters.map(({ wireName }) => wireName));
    const entries = Object.entries(request.params ?? {});
    for (const [name] of entries.filter(([candidate]) => !known.has(candidate))) {
      this.report(context, 'ReadmeExample/UnknownProperty', ['params', name], {
        severity: DiagnosticSeverity.note,
        message: `The README example passes ${name}, which is not a parameter of ${method.name}, so it is left out of the call.`,
        fix: `Remove ${name}, or name a parameter of ${method.name}.`,
      });
    }
    return Object.fromEntries(entries.filter(([name]) => known.has(name)));
  }

  /**
   * Whether the example gives every positional and required param a value, reporting each it does
   * not.
   */
  private hasEveryNeededParam(
    params: IJsonObject,
    method: IMethodModel,
    context: IModelDeclarationContext,
  ): boolean {
    const missing = method.parameters.filter(
      ({ wireName, isPositional, isRequired }) =>
        (isPositional || isRequired) && params[wireName] === undefined,
    );
    for (const { wireName } of missing) {
      this.report(context, 'ReadmeExample/MissingParam', ['params'], {
        severity: DiagnosticSeverity.note,
        message: `The README example gives no ${wireName}, which ${method.name} requires, so the README has no example call.`,
        fix: `Add ${wireName} to the example's params.`,
      });
    }
    return missing.length === 0;
  }

  /** Raises one finding at a key under the default example. */
  private report(
    context: IModelDeclarationContext,
    code: string,
    keyNames: readonly string[],
    finding: Pick<IDiagnostic, 'severity' | 'message' | 'fix'>,
  ): void {
    const keyPath = this.keyPathService.format([
      ...exampleSlotTokens,
      defaultSlotName,
      ...keyNames,
    ]);
    context.collector.add({
      ...finding,
      code,
      location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
      target: null,
    });
  }
}
