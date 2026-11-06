import type { IJsonObject, IReadmeExampleRequestConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import {
  isParameterFilledBySdk,
  isParameterRequiredInSignature,
  isParamsField,
  isPositionalArgument,
} from '../constants/parameter-presence.constant.js';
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
 * - The methods are searched depth first through the resources in config order, each resource's
 *   own methods before its sub-resources', then the client's own; of a method and its aliases,
 *   which share the endpoint, the method itself is chosen.
 * - A method a generated target leaves out (`skip`, `only`) is not configured for that target:
 *   `ReadmeExample/EndpointNotConfigured` (Error) naming the target, and the example is left out.
 * - A finding about a key the example does not write (`params`) is located at the example itself.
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
   * @param generatedTargets - the targets generated, each of which must write the method.
   * @returns the examples that fit, in slot order.
   */
  resolveReadmeExamples(
    resources: readonly IResourceModel[],
    clientMethods: readonly IMethodModel[],
    context: IModelDeclarationContext,
    generatedTargets: readonly string[],
  ): IReadmeExampleModel[] {
    const request = context.config.readme?.example_requests?.default;
    if (request === undefined) {
      return [];
    }
    const endpointKey = this.toEndpointKey(request.endpoint);
    const target =
      this.findTarget(endpointKey, resources, []) ??
      this.matchMethod(endpointKey, clientMethods, []);
    if (target === null) {
      this.report(context, 'ReadmeExample/EndpointNotConfigured', ['endpoint'], {
        severity: DiagnosticSeverity.error,
        message: `The README example endpoint '${request.endpoint}' is not a configured method, so the README has no example call.`,
        fix: "Write it as '<verb> <path>' exactly as a method under resources binds it.",
        target: null,
      });
      return [];
    }
    if (this.reportLeftOutTargets(request.endpoint, target, generatedTargets, context)) {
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
   * Finds the method an endpoint is bound to, depth first through the resources: each resource's
   * own methods before its sub-resources'.
   *
   * @param endpointKey - the endpoint as `"<lowercase verb> <path>"`.
   */
  private findTarget(
    endpointKey: string,
    resources: readonly IResourceModel[],
    parentPath: readonly string[],
  ): IReadmeExampleTarget | null {
    for (const resource of resources) {
      const resourcePath = [...parentPath, resource.name];
      const found =
        this.matchMethod(endpointKey, resource.methods, resourcePath) ??
        this.findTarget(endpointKey, resource.subresources, resourcePath);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }

  /** Finds the method among siblings bound to an endpoint, the method before its aliases. */
  private matchMethod(
    endpointKey: string,
    methods: readonly IMethodModel[],
    resourcePath: readonly string[],
  ): IReadmeExampleTarget | null {
    const matches = methods.filter(
      ({ httpMethod, path }) => `${httpMethod.toString()} ${path}` === endpointKey,
    );
    const method = matches.find(({ aliasOf }) => aliasOf === null) ?? matches.at(0);
    return method === undefined ? null : { resourcePath, method };
  }

  /**
   * Reports each generated target that leaves the example's method out, for which the endpoint is
   * not a configured method (UNCONFIRMED, D38; ruling M71).
   *
   * @returns whether any does, so the example is left out.
   */
  private reportLeftOutTargets(
    endpoint: string,
    target: IReadmeExampleTarget,
    generatedTargets: readonly string[],
    context: IModelDeclarationContext,
  ): boolean {
    const callee = [...target.resourcePath, target.method.name].join('.');
    const leftOut = generatedTargets.filter((generated) =>
      target.method.excludedTargets.includes(generated),
    );
    for (const generated of leftOut) {
      this.report(context, 'ReadmeExample/EndpointNotConfigured', ['endpoint'], {
        severity: DiagnosticSeverity.error,
        message: `The README example endpoint '${endpoint}' calls ${callee}, which ${generated} leaves out (skip or only), so its README has no example call.`,
        fix: `Name an endpoint ${generated} writes, or stop leaving ${callee} out of ${generated}.`,
        target: generated,
      });
    }
    return leftOut.length > 0;
  }

  /** Keeps the params the method takes, reporting each other one. */
  private keepKnownParams(
    request: IReadmeExampleRequestConfig,
    method: IMethodModel,
    context: IModelDeclarationContext,
  ): IJsonObject {
    const known = new Set(
      method.parameters
        .filter((parameter) => !isParameterFilledBySdk(parameter))
        .map(({ wireName }) => wireName),
    );
    const filled = new Set(
      method.parameters.filter(isParameterFilledBySdk).map(({ wireName }) => wireName),
    );
    const entries = Object.entries(request.params ?? {});
    for (const [name] of entries.filter(([candidate]) => !known.has(candidate))) {
      const isFilled = filled.has(name);
      const reason = isFilled
        ? `which the SDK fills in itself (x-stainless-const) and the caller does not pass`
        : `which is not a parameter of ${method.name}`;
      this.report(context, 'ReadmeExample/UnknownProperty', ['params', name], {
        severity: DiagnosticSeverity.note,
        message: `The README example passes ${name}, ${reason}, so it is left out of the call.`,
        fix: isFilled
          ? `Remove ${name}; the SDK sends it.`
          : `Remove ${name}, or name a parameter of ${method.name}.`,
        target: null,
      });
    }
    return Object.fromEntries(entries.filter(([name]) => known.has(name)));
  }

  /**
   * Whether the example gives every param the signature needs a value, reporting each it does not:
   * each positional argument, and each params field the signature requires, soft-required ones
   * included. A constant the SDK fills in is neither.
   */
  private hasEveryNeededParam(
    params: IJsonObject,
    method: IMethodModel,
    context: IModelDeclarationContext,
  ): boolean {
    const missing = method.parameters.filter(
      (parameter) =>
        (isPositionalArgument(parameter) ||
          (isParamsField(parameter) && isParameterRequiredInSignature(parameter))) &&
        params[parameter.wireName] === undefined,
    );
    for (const { wireName } of missing) {
      this.report(context, 'ReadmeExample/MissingParam', ['params'], {
        severity: DiagnosticSeverity.note,
        message: `The README example gives no ${wireName}, which ${method.name} requires, so the README has no example call.`,
        fix: `Add ${wireName} to the example's params.`,
        target: null,
      });
    }
    return missing.length === 0;
  }

  /**
   * Raises one finding at a key under the default example, or at the example itself when the
   * config does not write that key.
   */
  private report(
    context: IModelDeclarationContext,
    code: string,
    keyNames: readonly string[],
    finding: Pick<IDiagnostic, 'severity' | 'message' | 'fix' | 'target'>,
  ): void {
    const slotTokens = [...exampleSlotTokens, defaultSlotName];
    const { configDocument } = context;
    const keyLocation = this.keyPathService.locateConfigKey(configDocument, [
      ...slotTokens,
      ...keyNames,
    ]);
    context.collector.add({
      ...finding,
      code,
      location:
        keyLocation.config === null
          ? this.keyPathService.locateConfigKey(configDocument, slotTokens)
          : keyLocation,
    });
  }
}
