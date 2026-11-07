import type { ReadmeExampleSlotName } from '@stainlex/config';
import type { ISdkModel } from '@stainlex/sdk-model';
import type { TypeScriptNamingService } from '@stainlex/target-typescript';

import type { IReadmeOptionExampleText } from '../interfaces/i-readme-option-example-text.js';
import type { IReadmeExampleCall } from '../interfaces/i-readme-example-call.js';
import type { IReadmeSectionContext } from '../interfaces/i-readme-section-context.js';
import type { IReadmeSlotCall } from '../interfaces/i-readme-slot-call.js';

/** The fence that opens a TypeScript code block in the README. */
const typeScriptFence = '```ts';

/** The fence that closes any code block. */
const closingFence = '```';

/** The slot every other slot inherits from. */
const defaultSlot: ReadmeExampleSlotName = 'default';

/**
 * Builds the pieces every README section is made of: fenced code, the client's construction
 * statement, an example call as source text and the lookup of a slot's call (F34).
 */
export class ReadmeSnippetService {
  /**
   * @param typeScriptNamingService - cases client option names the way the writer does.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Wraps lines in a TypeScript code fence.
   *
   * @param lines - the code, without the fences.
   */
  fence(lines: readonly string[]): string {
    return [typeScriptFence, ...lines, closingFence].join('\n');
  }

  /**
   * Finds the example the config sets for a slot itself, with no fallback to `default`.
   *
   * @param context - the section context.
   * @param slot - the slot.
   * @returns the slot's call, or `null` when the config does not set the slot.
   */
  findOwnSlotCall(
    context: IReadmeSectionContext,
    slot: ReadmeExampleSlotName,
  ): IReadmeSlotCall | null {
    return context.slotCalls.find(({ example }) => example.name === slot) ?? null;
  }

  /**
   * Finds the call a section shows: the slot's own, or `default`'s when the config sets no such slot.
   *
   * @param context - the section context.
   * @param slot - the slot the section reads.
   * @returns the slot's call, or `null` when neither it nor `default` has one.
   */
  findSlotCall(
    context: IReadmeSectionContext,
    slot: ReadmeExampleSlotName,
  ): IReadmeSlotCall | null {
    return this.findOwnSlotCall(context, slot) ?? this.findOwnSlotCall(context, defaultSlot);
  }

  /**
   * Writes `const client = new Acme({ ... })` with the required options and any extra lines.
   *
   * @param model - the SDK model, for the client class, its options and the variable's name.
   * @param extraLines - further option lines, each already ending in a comma or comment.
   * @returns the statement, as lines joined by newlines.
   */
  buildClientConstruction(model: ISdkModel, extraLines: readonly string[]): string {
    const optionLines = model.client.options
      .filter((option) => option.isRequired)
      .map((option) => {
        const name = this.typeScriptNamingService.toCamelCase(option.name, model.casing);
        return option.environmentVariable === null
          ? `${name}: 'My ${model.client.className} ${this.typeScriptNamingService.toTitleWords(option.name, model.casing)}',`
          : `${name}: process.env['${option.environmentVariable}'], // This is the default and can be omitted`;
      });
    const lines = [...optionLines, ...extraLines];
    const { className } = model.client;
    const variable = model.readme.clientVariableName;
    return lines.length === 0
      ? `const ${variable} = new ${className}();`
      : [`const ${variable} = new ${className}({`, ...lines.map((line) => `  ${line}`), '});'].join(
          '\n',
        );
  }

  /**
   * Renders a call as source text.
   *
   * @param call - the call.
   * @param optionsArgument - a per-request options argument to add after the call's own arguments.
   */
  renderCall(call: IReadmeExampleCall, optionsArgument?: string): string {
    const args = optionsArgument === undefined ? call.args : [...call.args, optionsArgument];
    return `${call.callee}(${args.join(', ')})`;
  }

  /**
   * Writes the code of a section that sets an option on the client and, when the slot has a call,
   * the same option on one request.
   *
   * @param context - the section context.
   * @param slot - the slot whose call shows the per-request form.
   * @param text - the option lines of the client's construction, and the comment and options
   *   argument of the per-request call.
   */
  buildOptionExample(
    context: IReadmeSectionContext,
    slot: ReadmeExampleSlotName,
    text: IReadmeOptionExampleText,
  ): string {
    const slotCall = this.findSlotCall(context, slot);
    const perRequest =
      slotCall === null
        ? []
        : [
            '',
            `// ${text.requestComment}`,
            `await ${this.renderCall(slotCall.call, text.requestOptions)};`,
          ];
    return this.fence([
      '// Configure the default for all requests:',
      this.buildClientConstruction(context.model, text.clientLines),
      ...perRequest,
    ]);
  }
}
