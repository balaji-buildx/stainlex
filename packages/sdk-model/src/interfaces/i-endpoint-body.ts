import type { IOpenApiMediaType, IOpenApiSchema } from '@stainlex/openapi';

/**
 * An endpoint's request body or one of its responses, with a `$ref` into `components.requestBodies`
 * or `components.responses` followed (ruling S6), and the media type it travels as chosen once.
 */
export interface IEndpointBody {
  /** `requestBody` for the request body; the status code, such as `200` or `default`, for a response. */
  key: string;
  /** The body's `content`, by media type; `null` when it declares none. */
  content: Readonly<Record<string, IOpenApiMediaType>> | null;
  /**
   * The media type the body travels as: `application/json` when offered, else the first JSON media
   * type (`isJsonMediaType`), else the first of any, each in code-unit order, so the choice never
   * depends on key order in the spec (P3); `null` when `content` is absent or empty.
   */
  mediaType: string | null;
  /** Whether {@link mediaType} is JSON, by `isJsonMediaType`. */
  isJson: boolean;
  /** The schema under {@link mediaType}, as written, when that is JSON; `null` otherwise. */
  jsonSchema: IOpenApiSchema | null;
  /** The pointer segments of the schema under {@link mediaType}, which locate its findings. */
  schemaLocation: readonly string[];
  /** Whether a request body is `required`; always `false` for a response. */
  isRequired: boolean;
  /**
   * The JSON pointer of the body node, which locates its findings: `…/requestBody` or
   * `…/responses/200` inline, or the component a `$ref` names (`/components/requestBodies/NewItem`).
   */
  specPointer: string;
}
