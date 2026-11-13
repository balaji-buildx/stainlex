import type { IWrapperKind } from '../interfaces/i-wrapper-kind.js';
import { pythonImports } from './python-imports.constant.js';

/**
 * A resource's four wrapper classes, in the observed order: raw, async raw, streamed, async streamed
 * (`I resources/embeddings.py:213-246@12b6674`); a binary response goes through the custom wrapper
 * with the concrete class (`A resources/beta/files.py:636-720@40155da`).
 */
export const wrapperKinds: readonly IWrapperKind[] = [
  {
    classKey: 'rawResponse',
    resourceKey: 'sync',
    wrapper: pythonImports.toRawResponseWrapper,
    customWrapper: pythonImports.toCustomRawResponseWrapper,
    binaryClass: pythonImports.binaryApiResponse,
  },
  {
    classKey: 'asyncRawResponse',
    resourceKey: 'async',
    wrapper: pythonImports.asyncToRawResponseWrapper,
    customWrapper: pythonImports.asyncToCustomRawResponseWrapper,
    binaryClass: pythonImports.asyncBinaryApiResponse,
  },
  {
    classKey: 'streamingResponse',
    resourceKey: 'sync',
    wrapper: pythonImports.toStreamedResponseWrapper,
    customWrapper: pythonImports.toCustomStreamedResponseWrapper,
    binaryClass: pythonImports.streamedBinaryApiResponse,
  },
  {
    classKey: 'asyncStreamingResponse',
    resourceKey: 'async',
    wrapper: pythonImports.asyncToStreamedResponseWrapper,
    customWrapper: pythonImports.asyncToCustomStreamedResponseWrapper,
    binaryClass: pythonImports.asyncStreamedBinaryApiResponse,
  },
];
