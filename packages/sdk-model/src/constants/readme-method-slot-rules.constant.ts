import { DiagnosticSeverity } from '@stainlex/diagnostics';

import type { IReadmeMethodSlotRule } from '../interfaces/i-readme-method-slot-rule.js';
import { hasPaginatedMethod } from './paginated-method.constant.js';
import { hasStreamingMethod, isStreamingWritten } from './streaming-method.constant.js';

/**
 * The README example slots that must call a method of one kind: `pagination` a paginated method
 * and `streaming` a streaming one, as the config reference says of each (F34; OD-61 point 5,
 * OD-63 point 1). The codes are Stainless's (`Readme/Missing*Snippet`,
 * `ReadmeExample/MethodNot*`). A streaming method counts only when a generated target writes it as a
 * stream, so one whose `skip` leaves TypeScript out does not (OD-70).
 *
 * A `pagination` slot on an SDK with no paginated method is a Warning, and the README shows no
 * pagination section: O's committed config sets the slot (`stainless.yml:247-250`) while every one
 * of its methods is `paginated: false`, and O's README at `b90fe1f` has no pagination section (M7
 * parity round 1). A `streaming` slot on an SDK with no streaming method stays an Error: no pinned
 * SDK shows that config (UNCONFIRMED).
 */
export const readmeMethodSlotRules: readonly IReadmeMethodSlotRule[] = [
  {
    slot: 'pagination',
    methodKind: 'paginated',
    wrongMethodCode: 'ReadmeExample/MethodNotPaginated',
    missingSnippetCode: 'Readme/MissingPaginationSnippet',
    keyNotApplicableSeverity: DiagnosticSeverity.warning,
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
    keyNotApplicableSeverity: DiagnosticSeverity.error,
    keyNotApplicableFix: 'Configure streaming on a method, or remove the streaming slot.',
    wrongMethodFix: 'Name an endpoint of a streaming method.',
    hasMethod: hasStreamingMethod,
    isMethodOfKind: isStreamingWritten,
  },
];
