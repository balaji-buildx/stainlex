import type { ReadmeExampleSlotName } from '@stainlex/config';
import type { DiagnosticSeverity } from '@stainlex/diagnostics';

import type { IMethodModel } from './i-method-model.js';
import type { IResourceModel } from './i-resource-model.js';

/**
 * A README example slot that must call a method of one kind, a paginated or a streaming one, and
 * the findings it raises when it cannot (F34, OD-61, OD-63).
 */
export interface IReadmeMethodSlotRule {
  /** The slot, for example `pagination`. */
  slot: ReadmeExampleSlotName;
  /** The kind of method, as an adjective: `paginated` or `streaming`. */
  methodKind: string;
  /** The code raised when the slot names a method of another kind (Warning). */
  wrongMethodCode: string;
  /** The code raised when the SDK has such methods but the slot key is absent (Warning). */
  missingSnippetCode: string;
  /**
   * How severe `Config/KeyNotApplicable` is for a slot set on an SDK with no method of the kind: a
   * Warning where a pinned SDK shows Stainless building such a config with the section left out.
   */
  keyNotApplicableSeverity: DiagnosticSeverity;
  /** The fix of a slot set on an SDK with no method of the kind. */
  keyNotApplicableFix: string;
  /** The fix of a slot naming a method of another kind. */
  wrongMethodFix: string;
  /**
   * Whether the SDK has a method of the kind.
   *
   * @param methods - the client's own methods.
   * @param resources - the resource tree.
   * @param generatedTargets - the targets generated: a streaming method counts only when one of
   *   them writes it as a stream.
   */
  hasMethod(
    methods: readonly IMethodModel[],
    resources: readonly IResourceModel[],
    generatedTargets: readonly string[],
  ): boolean;
  /**
   * Whether one method is of the kind.
   *
   * @param method - the method the slot calls.
   * @param generatedTargets - the targets generated.
   */
  isMethodOfKind(method: IMethodModel, generatedTargets: readonly string[]): boolean;
}
