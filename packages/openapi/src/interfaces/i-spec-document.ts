import type { IOpenApiDocument } from './i-openapi-document.js';
import type { IPointerPositionIndex } from './i-pointer-position-index.js';

/**
 * One OpenAPI spec file, loaded: its bytes, its typed content and where each node came from.
 */
export interface ISpecDocument {
  /** The path the caller named, unchanged. */
  path: string;
  /** The file exactly as read, BOM included, so the input hash covers the bytes on disk (D24). */
  rawBytes: Uint8Array;
  /** The typed subset of the spec, with 3.1 nullable types normalised. */
  document: IOpenApiDocument;
  /** The source position of every node. */
  positions: IPointerPositionIndex;
  /** The spec's major.minor version. */
  openapiVersion: '3.0' | '3.1';
}
