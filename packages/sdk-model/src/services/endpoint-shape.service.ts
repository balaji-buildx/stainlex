import type {
  IOpenApiComponents,
  IOpenApiOperation,
  IOpenApiParameter,
  IOpenApiPathItem,
  IOpenApiRequestBody,
  IOpenApiResponse,
  SpecPointerService,
} from '@stainlex/openapi';

import { isJsonMediaType, jsonMediaType } from '../constants/openapi.constant.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IEndpointBody } from '../interfaces/i-endpoint-body.js';
import type { IEndpointResolution } from '../interfaces/i-endpoint-resolution.js';
import type { IResolvedSpecNode } from '../interfaces/i-resolved-spec-node.js';

/** A success status: `200`–`299`, or the `2XX` range. */
const successStatusPattern = /^2(?:\d\d|XX)$/;

/** The key of an operation's request body, which is also its pointer segment. */
const requestBodyKey = 'requestBody';

/**
 * Reads the parts of an endpoint a method is built from, its parameters, request body and success
 * response, through any `$ref` into `components` (ruling S6). `EndpointShapeReportService` reports
 * the parts the SDK model drops or cannot type.
 */
export class EndpointShapeService {
  /**
   * @param specPointerService - writes and reads the pointer of each part.
   */
  constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Reads one operation's parameters, request body and success response.
   *
   * @param pathItem - the operation's path item, whose parameters it inherits.
   * @param operation - the operation.
   * @param operationSegments - the operation's pointer segments, `['paths', path, verb]`.
   * @param components - the spec's components, which a `$ref` names.
   * @returns the parts, each with the pointer of the node it is, and the pointer of each `$ref`
   *   that could not be followed, which is recorded rather than dropped.
   */
  resolveParts(
    pathItem: IOpenApiPathItem,
    operation: IOpenApiOperation,
    operationSegments: readonly string[],
    components: IOpenApiComponents | undefined,
  ): Pick<IEndpoint, 'parameters' | 'requestBody' | 'successResponse' | 'unresolvedReferences'> {
    const resolution: IEndpointResolution = {
      operationSegments,
      components: components ?? {},
      unresolvedReferences: [],
    };
    return {
      parameters: this.mergeParameters(pathItem, operation, resolution),
      requestBody: this.resolveRequestBody(operation, resolution),
      successResponse: this.resolveSuccessResponse(operation, resolution),
      unresolvedReferences: resolution.unresolvedReferences,
    };
  }

  /**
   * Merges the path item's parameters with the operation's, as OpenAPI specifies: an operation
   * parameter replaces the path item's of the same name and `in`, in place. Each `$ref` is followed
   * first, so a shared parameter merges by its own name (ruling S6); one that cannot be followed
   * is recorded in the resolution instead. A parameter with no `name` or no `in` replaces nothing,
   * so each is reported on its own.
   */
  private mergeParameters(
    pathItem: IOpenApiPathItem,
    operation: IOpenApiOperation,
    resolution: IEndpointResolution,
  ): Array<IResolvedSpecNode<IOpenApiParameter>> {
    const { operationSegments } = resolution;
    const pathItemSegments = [...operationSegments.slice(0, -1), 'parameters'];
    const merged = this.resolveParameters(pathItem.parameters, pathItemSegments, resolution);
    const operationParameters = this.resolveParameters(
      operation.parameters,
      [...operationSegments, 'parameters'],
      resolution,
    );
    for (const entry of operationParameters) {
      const { name, in: location } = entry.node;
      const index =
        name === undefined || location === undefined
          ? -1
          : merged.findIndex(({ node }) => node.name === name && node.in === location);
      if (index === -1) {
        merged.push(entry);
      } else {
        merged[index] = entry;
      }
    }
    return merged;
  }

  /** Follows each parameter of one list to the parameter itself, in list order. */
  private resolveParameters(
    parameters: readonly IOpenApiParameter[] | undefined,
    listSegments: readonly string[],
    resolution: IEndpointResolution,
  ): Array<IResolvedSpecNode<IOpenApiParameter>> {
    return (parameters ?? []).flatMap((parameter, index) => {
      const resolved = this.followReference(
        {
          node: parameter,
          specPointer: this.specPointerService.format([...listSegments, String(index)]),
        },
        'parameters',
        resolution.components.parameters,
        resolution,
      );
      return resolved === null ? [] : [resolved];
    });
  }

  /** Follows the operation's request body to the body itself. */
  private resolveRequestBody(
    operation: IOpenApiOperation,
    resolution: IEndpointResolution,
  ): IEndpointBody | null {
    const { requestBody } = operation;
    const resolved =
      requestBody === undefined
        ? null
        : this.followReference(
            {
              node: requestBody,
              specPointer: this.specPointerService.format([
                ...resolution.operationSegments,
                requestBodyKey,
              ]),
            },
            'requestBodies',
            resolution.components.requestBodies,
            resolution,
          );
    return resolved === null
      ? null
      : this.toBody(requestBodyKey, resolved, resolved.node.required === true);
  }

  /**
   * Follows the operation's success response, the lowest `2xx` status or the `2XX` range in
   * code-unit order, to the response itself.
   */
  private resolveSuccessResponse(
    operation: IOpenApiOperation,
    resolution: IEndpointResolution,
  ): IEndpointBody | null {
    const responses = operation.responses ?? {};
    const status = Object.keys(responses)
      .filter((candidate) => successStatusPattern.test(candidate))
      .sort()
      .at(0);
    const response = status === undefined ? undefined : responses[status];
    const resolved =
      status === undefined || response === undefined
        ? null
        : this.followReference(
            {
              node: response,
              specPointer: this.specPointerService.format([
                ...resolution.operationSegments,
                'responses',
                status,
              ]),
            },
            'responses',
            resolution.components.responses,
            resolution,
          );
    return resolved === null || status === undefined ? null : this.toBody(status, resolved, false);
  }

  /**
   * Describes a request body or a response, choosing the media type it travels as: JSON when
   * offered, else the first JSON media type, else the first of any, in code-unit order (P3).
   */
  private toBody(
    key: string,
    resolved: IResolvedSpecNode<IOpenApiRequestBody | IOpenApiResponse>,
    isRequired: boolean,
  ): IEndpointBody {
    const content = resolved.node.content ?? null;
    const mediaType = this.chooseMediaType(Object.keys(content ?? {}));
    const isJson = isJsonMediaType(mediaType);
    return {
      key,
      content,
      mediaType: mediaType === '' ? null : mediaType,
      isJson,
      jsonSchema: isJson ? (content?.[mediaType]?.schema ?? null) : null,
      schemaLocation: this.locateSchema(resolved.specPointer, mediaType),
      isRequired,
      specPointer: resolved.specPointer,
    };
  }

  /** The pointer segments of the schema under one media type of a body. */
  private locateSchema(bodyPointer: string, mediaType: string): string[] {
    return [...(this.specPointerService.parse(bodyPointer) ?? []), 'content', mediaType, 'schema'];
  }

  /** Chooses the media type a body travels as, or `''` when it offers none. */
  private chooseMediaType(mediaTypes: readonly string[]): string {
    const sorted = [...mediaTypes].sort();
    if (sorted.includes(jsonMediaType)) {
      return jsonMediaType;
    }
    return sorted.find((candidate) => isJsonMediaType(candidate)) ?? sorted.at(0) ?? '';
  }

  /**
   * Follows a node's `$ref` chain into one `components` section.
   *
   * @param start - the node as written, with its own pointer.
   * @param section - the `components` section its `$ref` may name, for example `parameters`.
   * @param entries - that section's entries.
   * @param resolution - receives the node's pointer when its `$ref` cannot be followed.
   * @returns the node a `$ref` chain ends at with that component's pointer, or the node itself with
   *   its own; `null`, with the pointer recorded, when a `$ref` names nothing in the section (a node
   *   elsewhere, or a dangling one) or the chain loops.
   */
  private followReference<TNode extends IOpenApiParameter | IOpenApiRequestBody | IOpenApiResponse>(
    start: IResolvedSpecNode<TNode>,
    section: string,
    entries: Readonly<Record<string, TNode>> | undefined,
    resolution: IEndpointResolution,
  ): IResolvedSpecNode<TNode> | null {
    const seen = new Set<string>();
    let resolved = start;
    for (let reference = start.node.$ref; reference !== undefined; reference = resolved.node.$ref) {
      const name = this.toComponentName(reference, section);
      const target = name === null ? undefined : entries?.[name];
      if (target === undefined || seen.has(reference)) {
        resolution.unresolvedReferences.push(start.specPointer);
        return null;
      }
      seen.add(reference);
      resolved = { node: target, specPointer: reference.slice('#'.length) };
    }
    return resolved;
  }

  /**
   * Reads the component name a local `$ref` names in one `components` section.
   *
   * @returns `Cursor` for `#/components/parameters/Cursor` in `parameters`; `null` for a `$ref` to
   *   anything else.
   */
  private toComponentName(reference: string, section: string): string | null {
    const segments = reference.startsWith('#')
      ? this.specPointerService.parse(reference.slice('#'.length))
      : null;
    const [root, sectionName, name] = segments ?? [];
    const isComponent = segments?.length === 3 && root === 'components' && sectionName === section;
    return isComponent && name !== undefined ? name : null;
  }
}
