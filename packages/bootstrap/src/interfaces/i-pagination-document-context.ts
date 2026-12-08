import type {
  IOpenApiDocument,
  IOpenApiParameter,
  IOpenApiResponse,
  IOpenApiSchema,
} from '@stainlex/openapi';

/**
 * The parts of the document pagination matching looks references up in.
 */
export interface IPaginationDocumentContext {
  document: IOpenApiDocument;
  componentSchemas: Record<string, IOpenApiSchema>;
  componentParameters: Record<string, IOpenApiParameter>;
  componentResponses: Record<string, IOpenApiResponse>;
}
