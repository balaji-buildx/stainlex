import {
  type IMethodModel,
  isPositionalArgument,
  type ISdkModel,
  ResponseKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IApiMdMethodOwner, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { apiMdImportLineLimit } from '../constants/api-md-import.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/** What a method that returns no declared model resolves to, by response kind, UNCONFIRMED: no pinned SDK's `api.md` shows these for the stock runtime. */
const bodyResponseNames: ReadonlyMap<ResponseKind, string> = new Map([
  [ResponseKind.binary, 'BinaryAPIResponse'],
  [ResponseKind.text, 'str'],
]);

/**
 * Writes the Python SDK's `api.md` entries: the `Types:` import of a resource and the `<code>` line
 * of each method (F34).
 *
 * @remarks
 * The form is the observed one (`O api.md:1-27,60-62@b90fe1f`, `I api.md:1-12@12b6674`): a fenced
 * `from <package>.types import ...`, and one line per method that titles the HTTP verb and path,
 * links the resource file and the `**params` and return types' files. The path arguments are
 * positional (`O api.md:20@b90fe1f`) and the other arguments travel as `**params`. A page of the
 * return type (`SyncPage[...]`, `P api.md:97@03b3ec4`) is refused, because the skeleton writes no
 * paginated method; so is the import wrapping of a long `Types:` line, which breaks at 100
 * characters (UNCONFIRMED: `P api.md@03b3ec4` wraps at 108 or more and never at 99 or fewer).
 */
export class PythonApiMdLineService {
  /**
   * @param pythonLayoutService - names the files of the types and of the resource's package.
   * @param pythonNamingService - names the method and its path arguments.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Writes the fenced import of a resource's types.
   *
   * @param filePath - the resource's file, `src/<package>/resources/<name>.py`.
   * @param typeNames - the types' names.
   * @returns the fence's lines; none when there is no type.
   * @throws UnwritableSdkModelException, as an internal guard, for a file outside `src/<package>/`.
   */
  renderTypes(filePath: string, typeNames: readonly string[]): string[] {
    if (typeNames.length === 0) {
      return [];
    }
    const [root, packageName] = filePath.split('/');
    if (root !== 'src' || packageName === undefined) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        `the types of ${filePath}`,
        'api.md names types of a file under src/<package>/',
      );
    }
    const line = `from ${packageName}.types import ${typeNames.join(', ')}`;
    const importLines =
      line.length > apiMdImportLineLimit
        ? [`from ${packageName}.types import (`, ...typeNames.map((name) => `    ${name},`), ')']
        : [line];
    return ['```python', ...importLines, '```'];
  }

  /**
   * Writes the entry of one HTTP method.
   *
   * @param method - the method.
   * @param owner - the client path to the method and the file that holds it.
   * @param model - the SDK model.
   * @returns the line.
   * @throws UnwritableSdkModelException, as an internal guard, for a paginated method.
   */
  renderMethodLine(method: IMethodModel, owner: IApiMdMethodOwner, model: ISdkModel): string {
    const positional = method.parameters
      .filter(isPositionalArgument)
      .map(({ name }) => this.pythonNamingService.toMemberName(name));
    const paramsLink =
      method.paramsTypeName === null
        ? []
        : [
            `\\*\\*<a href="${this.pythonLayoutService.toModuleFilePath(
              model,
              this.pythonLayoutService.toMethodParamsModulePath(method.paramsTypeName),
            )}">params</a>`,
          ];
    const name = this.pythonNamingService.toMemberName(method.name);
    return `- <code title="${method.httpMethod} ${method.path}">${owner.clientPath}.<a href="./${owner.filePath}">${name}</a>(${[...positional, ...paramsLink].join(', ')}) -> ${this.renderReturnType(method, model)}</code>`;
  }

  /**
   * Writes what a method resolves to: a declared model, linked to its file; a stream; the binary or
   * text body; or `None`.
   *
   * @param method - the method.
   * @param model - the SDK model.
   * @returns the return type, as the HTML of the line.
   */
  private renderReturnType(method: IMethodModel, model: ISdkModel): string {
    if (method.pagination !== null) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        `method ${method.name}`,
        'api.md names no page class: the skeleton writes no paginated method',
      );
    }
    const { streaming } = method;
    if (streaming !== null && streaming.paramDiscriminator === null) {
      return `Stream[${streaming.eventTypeName ?? 'object'}]`;
    }
    return bodyResponseNames.get(method.responseKind) ?? this.renderModelReturnType(method, model);
  }

  /**
   * Writes a declared model, linked to its file, or `None` for a response that is no model.
   *
   * @param method - the method.
   * @param model - the SDK model.
   * @returns the model's name, as the HTML of the line.
   */
  private renderModelReturnType(method: IMethodModel, model: ISdkModel): string {
    const { responseType } = method;
    if (responseType?.kind !== TypeReferenceKind.model) {
      return 'None';
    }
    const definition = this.pythonLayoutService
      .listWrittenModels(model)
      .find(({ name }) => name === responseType.name);
    if (definition === undefined) {
      return responseType.name;
    }
    const filePath = this.pythonLayoutService.toModuleFilePath(
      model,
      this.pythonLayoutService.toModelModulePath(definition),
    );
    return `<a href="./${filePath}">${responseType.name}</a>`;
  }
}
