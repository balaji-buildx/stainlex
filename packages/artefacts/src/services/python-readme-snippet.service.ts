import type { ReadmeExampleSlotName } from '@stainlex/config';
import type { ISdkModel } from '@stainlex/sdk-model';
import type { ILanguageProfile, IRenderedArgument } from '@stainlex/writer-kit';

import { closingFence, openingFence } from '../constants/readme-fence.constant.js';
import {
  defaultPythonResultName,
  defaultPythonVersion,
  pythonAsyncClientPrefix,
  pythonIdentifierPattern,
  pythonLowerBoundPattern,
} from '../constants/python-readme.constant.js';
import type { IReadmeSectionContext } from '../interfaces/i-readme-section-context.js';
import type { IPythonCallVia } from '../interfaces/i-python-call-via.js';
import type { IReadmeSlotCall } from '../interfaces/i-readme-slot-call.js';
import type { ReadmeSnippetService } from './readme-snippet.service.js';

/** The indent of an argument inside a call's parentheses. */
const argumentIndent = '    ';

/**
 * Builds the pieces the Python README's sections are made of: the client's construction in the
 * forms O shows, the result of an example call, and the names the README reads from the model (F34).
 */
export class PythonReadmeSnippetService {
  /**
   * @param readmeSnippetService - fences code and renders a slot's call.
   * @param languageProfile - the Python profile, which writes the client construction and names the
   *   options.
   */
  constructor(
    private readonly readmeSnippetService: ReadmeSnippetService,
    private readonly languageProfile: ILanguageProfile,
  ) {}

  /**
   * Wraps lines in a `python` code fence.
   *
   * @param lines - the code, without the fences.
   */
  fence(lines: readonly string[]): string {
    return this.readmeSnippetService.fence(lines);
  }

  /**
   * Wraps lines in a code fence with an explicit tag: the README's shell blocks and the `py` blocks
   * O writes beside its `python` ones.
   *
   * @param tag - the language tag.
   * @param lines - the code, without the fences.
   */
  fenceAs(tag: string, lines: readonly string[]): string {
    return [`${openingFence}${tag}`, ...lines, closingFence].join('\n');
  }

  /**
   * Names the client class.
   *
   * @param model - the SDK model.
   * @param isAsync - whether it is the async client.
   * @returns `<Client>` or `Async<Client>`.
   */
  toClientClassName(model: ISdkModel, isAsync: boolean): string {
    return `${isAsync ? pythonAsyncClientPrefix : ''}${model.client.className}`;
  }

  /**
   * Names the distribution `pip install` takes: `targets.python.project_name`, else the package.
   *
   * @param context - the section context.
   */
  toDistributionName(context: IReadmeSectionContext): string {
    return context.model.pythonTarget?.projectName ?? context.packageName;
  }

  /**
   * Names the lowest Python version the README states, from the config's `python_version_range`
   * when it is a `>= 3.N` bound, else the stock one.
   *
   * @param model - the SDK model.
   * @returns the version, such as `3.9`.
   */
  findMinimumPythonVersion(model: ISdkModel): string {
    const minor = pythonLowerBoundPattern.exec(model.pythonTarget?.pythonVersionRange ?? '')?.[1];
    return minor === undefined ? defaultPythonVersion : `3.${minor}`;
  }

  /**
   * Lists the client's required options as the README passes them: an option read from the
   * environment is read there and commented as the default, any other gets a placeholder.
   *
   * @param model - the SDK model.
   */
  listRequiredOptions(model: ISdkModel): IRenderedArgument[] {
    return model.client.options
      .filter((option) => option.isRequired)
      .map((option) => {
        const name = this.languageProfile.toClientOptionName(option.name, model.casing);
        return option.environmentVariable === null
          ? {
              name,
              valueSource: this.languageProfile.toScalarLiteral(
                `My ${this.languageProfile.toTitleWords(option.name, model.casing)}`,
              ),
              comment: null,
            }
          : {
              name,
              valueSource: this.languageProfile.renderEnvironmentRead(option.environmentVariable),
              comment: 'This is the default and can be omitted',
            };
      });
  }

  /**
   * Writes the construction that names every required option (`O README.md:22-26@b90fe1f`).
   *
   * @param model - the SDK model.
   * @param isAsync - whether it constructs the async client.
   */
  renderFullClient(model: ISdkModel, isAsync: boolean): string {
    return this.languageProfile.renderClientConstruction(
      model.readme.clientVariableName,
      this.toClientClassName(model, isAsync),
      this.listRequiredOptions(model),
    );
  }

  /**
   * Writes the construction of the sync client that leaves what the environment gives to the
   * client's default and sets the given options (`O README.md:121-124@b90fe1f`).
   *
   * @param model - the SDK model.
   * @param optionLines - the options set, each line as it sits inside the parentheses, unindented.
   */
  renderClientWithOptions(model: ISdkModel, optionLines: readonly string[]): string {
    const unreadOptions = this.listRequiredOptions(model)
      .filter(({ comment }) => comment === null)
      .map(({ name, valueSource }) => `${name}=${valueSource},`);
    const lines = [...unreadOptions, ...optionLines];
    const head = `${model.readme.clientVariableName} = ${this.toClientClassName(model, false)}(`;
    return lines.length === 0
      ? `${head})`
      : [head, ...lines.map((line) => `${argumentIndent}${line}`), ')'].join('\n');
  }

  /**
   * Finds the call a section shows.
   *
   * @param context - the section context.
   * @param slot - the slot the section reads.
   * @returns the slot's call, or `null` when neither it nor `default` has one.
   */
  findCall(context: IReadmeSectionContext, slot: ReadmeExampleSlotName): IReadmeSlotCall | null {
    return this.readmeSnippetService.findSlotCall(context, slot);
  }

  /**
   * Finds the example the config sets for a slot itself, with no fallback to `default`.
   *
   * @param context - the section context.
   * @param slot - the slot.
   * @returns the slot's call, or `null` when the config does not set the slot.
   */
  findOwnCall(context: IReadmeSectionContext, slot: ReadmeExampleSlotName): IReadmeSlotCall | null {
    return this.readmeSnippetService.findOwnSlotCall(context, slot);
  }

  /**
   * Writes a slot's call reached another way: through `with_options(...)` on the client, or
   * through an accessor such as `with_raw_response` set before the method (`O README.md:111-112,
   * 206-209@b90fe1f`).
   *
   * @param model - the SDK model, whose client variable starts the call.
   * @param slotCall - the slot's call.
   * @param via - the options of `with_options`, or the accessor; at most one is given.
   * @returns the call, as source text.
   */
  renderCallVia(model: ISdkModel, slotCall: IReadmeSlotCall, via: IPythonCallVia): string {
    const { callee, args } = slotCall.call;
    const variable = model.readme.clientVariableName;
    const path = callee.slice(variable.length + 1);
    const methodStart = path.lastIndexOf('.') + 1;
    const resourcePath = path.slice(0, methodStart);
    const accessor = via.accessor === undefined ? '' : `${via.accessor}.`;
    const options = via.options === undefined ? '' : `.with_options(${via.options})`;
    return `${variable}${options}.${resourcePath}${accessor}${path.slice(methodStart)}(${args.join(', ')})`;
  }

  /**
   * Writes the lines that run a call and keep its result, then print the slot's
   * `response_property` (`I README.md:46-58@12b6674`).
   *
   * @param slotCall - the slot's call.
   * @param isAwaited - whether the call is awaited, as in the async client.
   */
  renderResultLines(slotCall: IReadmeSlotCall, isAwaited: boolean): string[] {
    const result = slotCall.example.assignTo ?? defaultPythonResultName;
    const call = this.readmeSnippetService.renderCall(slotCall.call);
    const property = slotCall.example.responseProperty;
    const printed =
      property !== null && pythonIdentifierPattern.test(property) ? `${result}.${property}` : null;
    return [
      `${result} = ${isAwaited ? 'await ' : ''}${call}`,
      ...(printed === null ? [] : [`print(${printed})`]),
    ];
  }
}
