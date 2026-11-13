/** A JSON object, as a payload holds it. */
export interface IJsonObject {
  readonly [key: string]: IJsonValue;
}

/** Any JSON value. */
export type IJsonValue = string | number | boolean | null | readonly IJsonValue[] | IJsonObject;

/** The slice of an OpenAPI 3.0 schema the payload check reads. */
export interface IOpenApiSchema {
  /** A `#/components/schemas/<name>` reference; every other field is then absent. */
  readonly $ref?: string;
  readonly type?: string;
  readonly nullable?: boolean;
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, IOpenApiSchema>>;
  readonly items?: IOpenApiSchema;
  readonly enum?: readonly IJsonValue[];
  readonly allOf?: readonly IOpenApiSchema[];
  readonly oneOf?: readonly IOpenApiSchema[];
  readonly anyOf?: readonly IOpenApiSchema[];
}

/** A media type entry of a request body or response. */
export interface IOpenApiMediaType {
  readonly schema?: IOpenApiSchema;
}

/** A response header entry; only its presence is read. */
export interface IOpenApiHeader {
  readonly $ref?: string;
}

/** A response, or a `#/components/responses/<name>` reference to one. */
export interface IOpenApiResponse {
  readonly $ref?: string;
  readonly headers?: Readonly<Record<string, IOpenApiHeader>>;
  readonly content?: Readonly<Record<string, IOpenApiMediaType>>;
}

/** A request body. */
export interface IOpenApiRequestBody {
  readonly content?: Readonly<Record<string, IOpenApiMediaType>>;
}

/** A query or path parameter, or a reference to one. */
export interface IOpenApiParameter {
  readonly $ref?: string;
  readonly name?: string;
  readonly in?: string;
  readonly required?: boolean;
  readonly schema?: IOpenApiSchema;
}

/** The slice of an OpenAPI server entry the departure check reads. */
export interface IOpenApiServer {
  readonly url: string;
}

/** One operation of a path. */
export interface IOpenApiOperation {
  readonly operationId: string;
  readonly parameters?: readonly IOpenApiParameter[];
  readonly requestBody?: IOpenApiRequestBody;
  readonly responses: Readonly<Record<string, IOpenApiResponse>>;
  readonly servers?: readonly IOpenApiServer[];
}

/** A path's operations, keyed by lower-case method. */
export type IOpenApiPathItem = Readonly<Record<string, IOpenApiOperation>>;

/** The reusable parts the payload check resolves references into. */
export interface IOpenApiComponents {
  readonly schemas: Readonly<Record<string, IOpenApiSchema>>;
  readonly responses: Readonly<Record<string, IOpenApiResponse>>;
  readonly parameters: Readonly<Record<string, IOpenApiParameter>>;
}

/** The slice of GitHub's OpenAPI description the payload check reads. */
export interface IOpenApiDocument {
  readonly paths: Readonly<Record<string, IOpenApiPathItem>>;
  readonly components: IOpenApiComponents;
}

/** What a payload check reads: the description its references resolve in, and the paths it skips. */
export interface ISchemaCheckContext {
  readonly document: IOpenApiDocument;
  /** Paths as written in violations (`$.head.repo`, `$.labels[]`); the caller names each departure. */
  readonly exemptPaths: readonly string[];
}
