import type {
  IReadmeExampleRequestsConfig,
  IReadmeExampleSlotConfig,
  KeyPathService,
  ReadmeExampleSlotName,
} from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import { readmeMethodSlotRules } from '../constants/readme-method-slot-rules.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IReadmeExampleScope } from '../interfaces/i-readme-example-scope.js';
import type { IReadmeExampleTarget } from '../interfaces/i-readme-example-target.js';

/** The config keys that lead to the README example slots (F34). */
const exampleSlotTokens = ['readme', 'example_requests'];

/** The slot whose `file_param` names the parameter the README writes a file into. */
const fileUploadsSlot: ReadmeExampleSlotName = 'file_uploads';

/**
 * Checks that each README example slot fits what the README does with it, and reports every
 * README example finding at its config key (F34; OD-61 points 5 and 7, OD-63 point 1).
 *
 * @remarks
 * - A `pagination` or `streaming` slot must call a method of that kind. Set on an SDK with no such
 *   method it is `Config/KeyNotApplicable` (Error); naming a method of another kind it is
 *   `ReadmeExample/MethodNotPaginated` or `ReadmeExample/MethodNotStreaming` (Warning). The example
 *   is kept either way, so the other keys it sets still count, and the README shows no call for it.
 * - An SDK with such methods whose config does not set the slot key gets
 *   `Readme/MissingPaginationSnippet` or `Readme/MissingStreamingSnippet` (Warning). A slot that is
 *   set but does not resolve has already been reported, so it raises neither.
 * - The README writes some values itself: the `file_uploads` file, into the parameter
 *   `file_param` names, and a dual-mode streaming method's discriminator (`stream: true`). Those
 *   count as given, so the example is not left out as missing them.
 */
export class ReadmeExampleFitService {
  /**
   * @param keyPathService - writes the key paths that locate the findings.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Reports each slot key the README needs but the config leaves out.
   *
   * @param requests - `readme.example_requests`, or `undefined` when the config has none.
   * @param scope - the methods of the SDK and where it reports.
   */
  reportMissingSnippets(
    requests: IReadmeExampleRequestsConfig | undefined,
    scope: IReadmeExampleScope,
  ): void {
    const { configDocument, collector } = scope.context;
    const location =
      this.keyPathService.locateConfigKey(configDocument, exampleSlotTokens).config === null
        ? this.keyPathService.locateConfigKey(configDocument, ['readme'])
        : this.keyPathService.locateConfigKey(configDocument, exampleSlotTokens);
    for (const rule of readmeMethodSlotRules) {
      if (requests?.[rule.slot] !== undefined) {
        continue;
      }
      if (rule.hasMethod(scope.clientMethods, scope.resources)) {
        collector.add({
          code: rule.missingSnippetCode,
          severity: DiagnosticSeverity.warning,
          message: `The SDK has ${rule.methodKind} methods, but readme.example_requests.${rule.slot} is not set, so the README shows no ${rule.slot} call.`,
          location,
          target: null,
          fix: `Set readme.example_requests.${rule.slot} to an endpoint of a ${rule.methodKind} method.`,
        });
      }
    }
  }

  /**
   * Reports a `pagination` or `streaming` slot the README cannot show as a call of its kind.
   *
   * @param slot - the slot's name; any other slot is not checked.
   * @param target - the method the slot calls.
   * @param scope - the methods of the SDK and where it reports.
   */
  reportSlotFit(
    slot: ReadmeExampleSlotName,
    target: IReadmeExampleTarget,
    scope: IReadmeExampleScope,
  ): void {
    const rule = readmeMethodSlotRules.find((candidate) => candidate.slot === slot);
    if (rule === undefined) {
      return;
    }
    if (!rule.hasMethod(scope.clientMethods, scope.resources)) {
      this.report(scope.context, 'Config/KeyNotApplicable', [slot], {
        severity: DiagnosticSeverity.error,
        message: `The README example slot ${slot} is set, but no method of the SDK is ${rule.methodKind}, so the README has no ${slot} section to show it in.`,
        fix: rule.keyNotApplicableFix,
        target: null,
      });
    } else if (!rule.isMethodOfKind(target.method)) {
      this.report(scope.context, rule.wrongMethodCode, [slot, 'endpoint'], {
        severity: DiagnosticSeverity.warning,
        message: `The README ${slot} example calls ${target.method.name}, which is not ${rule.methodKind}, so the README shows no call for it.`,
        fix: rule.wrongMethodFix,
        target: null,
      });
    }
  }

  /**
   * Resolves the `file_uploads` slot's `file_param` to the parameter the README writes a file into.
   *
   * @param slot - the slot's name; only `file_uploads` reads `file_param`.
   * @param request - the slot's keys over `default`'s.
   * @param method - the method the slot calls.
   * @param context - where it reports.
   * @returns the parameter's wire name; `null` when the slot sets none, or names no parameter of
   *   the method (`ReadmeExample/UnknownProperty`, Note) or one that is not a file
   *   (`ReadmeExample/InvalidParameter`, Note), so the README writes no file.
   */
  resolveFileParam(
    slot: ReadmeExampleSlotName,
    request: IReadmeExampleSlotConfig,
    method: IMethodModel,
    context: IModelDeclarationContext,
  ): string | null {
    const fileParam = request.file_param;
    if (slot !== fileUploadsSlot || fileParam === undefined) {
      return null;
    }
    const parameter = method.parameters.find(({ wireName }) => wireName === fileParam);
    const isFile =
      parameter?.type.kind === TypeReferenceKind.primitive &&
      parameter.type.primitive === PrimitiveKind.file;
    if (isFile) {
      return fileParam;
    }
    this.report(
      context,
      parameter === undefined ? 'ReadmeExample/UnknownProperty' : 'ReadmeExample/InvalidParameter',
      [slot, 'file_param'],
      {
        severity: DiagnosticSeverity.note,
        message:
          parameter === undefined
            ? `The README file_uploads example's file_param ${fileParam} is not a parameter of ${method.name}, so the README writes no file.`
            : `The README file_uploads example's file_param ${fileParam} is not a file parameter of ${method.name}, so the README writes no file.`,
        fix: `Name the parameter of ${method.name} that takes the file.`,
        target: null,
      },
    );
    return null;
  }

  /**
   * Lists the parameters whose value the README writes itself, which an example need not give.
   *
   * @param slot - the slot's name.
   * @param method - the method the slot calls.
   * @param fileParam - the resolved `file_param`, or `null`.
   * @returns the `file_uploads` file parameter, and a `streaming` slot's dual-mode discriminator.
   */
  listSuppliedParams(
    slot: ReadmeExampleSlotName,
    method: IMethodModel,
    fileParam: string | null,
  ): readonly string[] {
    const discriminator = slot === 'streaming' ? method.streaming?.paramDiscriminator : null;
    return [fileParam, discriminator ?? null].filter((name): name is string => name !== null);
  }

  /**
   * Raises one finding at a key under a slot, or at the slot itself when the config does not write
   * that key (an inherited one, or an absent one).
   *
   * @param context - the config and the collector.
   * @param code - the finding's code.
   * @param keyNames - the slot's name, then the key names below it.
   * @param finding - its severity, message, fix and target.
   */
  report(
    context: IModelDeclarationContext,
    code: string,
    keyNames: readonly string[],
    finding: Pick<IDiagnostic, 'severity' | 'message' | 'fix' | 'target'>,
  ): void {
    const [slot = ''] = keyNames;
    const { configDocument } = context;
    const keyLocation = this.keyPathService.locateConfigKey(configDocument, [
      ...exampleSlotTokens,
      ...keyNames,
    ]);
    context.collector.add({
      ...finding,
      code,
      location:
        keyLocation.config === null
          ? this.keyPathService.locateConfigKey(configDocument, [...exampleSlotTokens, slot])
          : keyLocation,
    });
  }
}
