import type { IReadmeMethodSlotRule } from '../interfaces/i-readme-method-slot-rule.js';
import { hasPaginatedMethod } from './paginated-method.constant.js';
import { hasStreamingMethod, isStreamingWritten } from './streaming-method.constant.js';

/**
 * The README example slots that must call a method of one kind: `pagination` a paginated method
 * and `streaming` a streaming one, as the config reference says of each (F34; OD-61 point 5,
 * OD-63 point 1). The codes are Stainless's (`Readme/Missing*Snippet`,
 * `ReadmeExample/MethodNot*`). A streaming method counts only when a generated target writes it as a
 * stream, so one whose `skip` leaves TypeScript out does not (OD-70).
 */
export const readmeMethodSlotRules: readonly IReadmeMethodSlotRule[] = [
  {
    slot: 'pagination',
    methodKind: 'paginated',
    wrongMethodCode: 'ReadmeExample/MethodNotPaginated',
    missingSnippetCode: 'Readme/MissingPaginationSnippet',
    keyNotApplicableFix: 'Configure pagination for a list method, or remove the pagination slot.',
    wrongMethodFix: 'Name an endpoint of a paginated list method.',
    hasMethod: hasPaginatedMethod,
    isMethodOfKind: ({ pagination }) => pagination !== null,
  },
  {
    slot: 'streaming',
    methodKind: 'streaming',
    wrongMethodCode: 'ReadmeExample/MethodNotStreaming',
    missingSnippetCode: 'Readme/MissingStreamingSnippet',
    keyNotApplicableFix: 'Configure streaming on a method, or remove the streaming slot.',
    wrongMethodFix: 'Name an endpoint of a streaming method.',
    hasMethod: hasStreamingMethod,
    isMethodOfKind: isStreamingWritten,
  },
];
