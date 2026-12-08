import type {
  IOpenApiMediaType,
  IOpenApiOperation,
  IOpenApiResponse,
  IOpenApiSchema,
} from '@stainlex/openapi';

import type { SchemaReferenceService } from './schema-reference.service.js';
import type { SpecWalkService } from './spec-walk.service.js';

/** The response media type read first. */
const preferredMediaType = 'application/json';

/** A success status code written as three digits; `2XX` ranges and `default` are not read. */
const successStatusPattern = /^2\d\d$/;

/**
 * Reads the schemas of an operation's success responses, the one reading model selection and
 * pagination matching share.
 */
export class ResponseSchemaService {
  public constructor(
    private readonly specWalkService: SpecWalkService,
    private readonly schemaReferenceService: SchemaReferenceService,
  ) {}

  /**
   * Lists the body schema of each three-digit `2xx` response, in code-point order of the status code.
   *
   * @param operation - the operation whose responses are read.
   * @param componentResponses - the `components.responses` map, which a local `$ref` response is
   *   followed into, one level.
   * @returns one schema per success response that has one: the `application/json` media type's, else
   *   the first media type's in code-point order. The schema is returned as written, a `$ref` included.
   */
  public listSuccessSchemas(
    operation: IOpenApiOperation,
    componentResponses: Record<string, IOpenApiResponse>,
  ): IOpenApiSchema[] {
    const responses = operation.responses ?? {};
    return Object.keys(responses)
      .filter((code) => successStatusPattern.test(code))
      .sort((left, right) => this.specWalkService.compareByCodePoint(left, right))
      .flatMap((code) => {
        const response = this.followResponseReference(responses[code], componentResponses);
        const schema = this.readContentSchema(response?.content ?? {});
        return schema === undefined ? [] : [schema];
      });
  }

  /** The response itself, or the `components.responses` entry a local `$ref` names (one hop only). */
  private followResponseReference(
    response: IOpenApiResponse | undefined,
    componentResponses: Record<string, IOpenApiResponse>,
  ): IOpenApiResponse | undefined {
    const name =
      response?.$ref === undefined
        ? null
        : this.schemaReferenceService.parseComponentName(response.$ref, 'responses');
    if (name === null) {
      return response;
    }
    return Object.hasOwn(componentResponses, name) ? componentResponses[name] : undefined;
  }

  /** The schema of `application/json`, else of the first media type in code-point order. */
  private readContentSchema(
    content: Record<string, IOpenApiMediaType>,
  ): IOpenApiSchema | undefined {
    const [firstMediaType = ''] = Object.keys(content).sort((left, right) =>
      this.specWalkService.compareByCodePoint(left, right),
    );
    return (content[preferredMediaType] ?? content[firstMediaType])?.schema;
  }
}
