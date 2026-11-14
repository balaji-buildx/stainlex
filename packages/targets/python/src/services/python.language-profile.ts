import type {
  ICasingModel,
  IMethodModel,
  IMethodStreamingModel,
  IModelDefinition,
  ISdkModel,
  IWebhookUnwrapMethodModel,
  ModelNamingService,
} from '@stainlex/sdk-model';
import {
  ArtefactKind,
  type IArtefactSupport,
  type ILanguageProfile,
  type IRenderedArgument,
  type ReadmeSectionKind,
  type IWrittenResource,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { isWritablePythonName } from '../constants/python-identifier.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import { takenClientMemberNames } from '../constants/conformance-option-names.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * The Python skeleton's language profile: every answer is the one the Python writer gives, so a
 * README or `api.md` line never names a member the skeleton lacks.
 *
 * @remarks
 * - Names are written as the config or wire spells them (snake_case), because the skeleton converts
 *   none; type names are PascalCase, through the model naming service.
 * - What the skeleton never writes (streaming, webhooks, WebSockets, pagination, models outside a
 *   resource) answers "none"; naming one of them is unreachable and throws the writer's own guard.
 * - Paths are relative to the package, because the profile does not know the package's name:
 *   `clientMethodsFilePath` is `_client.py` and a models-only file `types/<name>.py`. The port names
 *   paths from the SDK's root (task 316); giving it the model is an M5 port change.
 * - The ON-7 rendering members render a Python example: keyword arguments, `os.environ`, `for` and
 *   `async for`. The `api.md` members throw the writer's own guard until task 422 writes `api.md`.
 */
export class PythonLanguageProfile implements ILanguageProfile {
  readonly target = pythonTarget;

  readonly clientMethodsFilePath = '_client.py';

  /**
   * The language-neutral artefacts, `LICENSE` and `.stats.yml`, and the breaking-change workflow,
   * whose service writes Python's own check (F41). The README, `api.md`, the organisation files, the
   * migration guide and the mock spec are written in TypeScript's shape today, so Python gets them
   * from M5 (F22). Each one skipped raises a Warning (ON-25).
   */
  readonly artefactSupport: IArtefactSupport = {
    writtenArtefacts: [
      ArtefactKind.license,
      ArtefactKind.stats,
      ArtefactKind.breakingChangeWorkflow,
    ],
    owner: 'F22 (M5)',
  };

  readonly codeFenceLanguage = 'python';

  /** None: the README is not written for Python until task 422 (`artefactSupport`). */
  readonly readmeSectionPlan: readonly ReadmeSectionKind[] = [];

  /**
   * @param modelNamingService - cases title words.
   * @param pythonNamingService - names members and types.
   * @param pythonLayoutService - lists what the writer writes.
   */
  constructor(
    private readonly modelNamingService: ModelNamingService,
    private readonly pythonNamingService: PythonNamingService,
    private readonly pythonLayoutService: PythonLayoutService,
  ) {}

  /** A resource property or method: its snake_case name, a keyword escaped. */
  toMemberName(name: string): string {
    return this.pythonNamingService.toMemberName(name);
  }

  /** A positional argument: the parameter's snake_case name. */
  toArgumentName(name: string): string {
    return this.pythonNamingService.toMemberName(name);
  }

  /** A client option: its snake_case name. */
  toClientOptionName(name: string): string {
    return this.pythonNamingService.toMemberName(name);
  }

  /**
   * {@inheritDoc ILanguageProfile.isClientOptionNameFree}
   *
   * @remarks
   * Python: the option is written as it is named, so the name must be a writable identifier and not
   * one the skeleton's client already has: a constructor argument it takes (`base_url`, `timeout`,
   * `max_retries`, `default_headers`, `default_query`, `http_client`) or a member of the client and
   * its base (`auth_headers`, `get`, `request`). The skeleton writes no scheme helper, so the scheme
   * names take nothing.
   */
  isClientOptionNameFree(optionName: string): boolean {
    return isWritablePythonName(optionName) && !takenClientMemberNames.includes(optionName);
  }

  /** A dict key: always a string literal. */
  toPropertyKey(name: string): string {
    return this.toScalarLiteral(name);
  }

  /** A type or class: PascalCase. */
  toTypeName(name: string, casing: ICasingModel): string {
    return this.pythonNamingService.toTypeName(name, casing);
  }

  /** Capitalised words, e.g. `Api Key`. */
  toTitleWords(name: string, casing: ICasingModel): string {
    return this.modelNamingService.toCapitalWords(name, casing);
  }

  /** Unreachable: the skeleton writes no paginated method. */
  toPageAliasName(itemModelName: string): string {
    return this.pythonNamingService.toPageAliasName(itemModelName);
  }

  /** Unreachable until task 422 lists webhook methods: it names the event type, which task 416 writes as the union. */
  toWebhookEventTypeName(resourceClassName: string, method: IWebhookUnwrapMethodModel): string {
    throw new UnwritableSdkModelException(
      pythonTarget,
      `method ${resourceClassName}.${method.name}`,
      'webhook-unwrap methods',
    );
  }

  /** A Python literal: a double-quoted string, `True`/`False`, or the number. */
  toScalarLiteral(value: string | number | boolean): string {
    if (typeof value === 'boolean') {
      return value ? 'True' : 'False';
    }
    return typeof value === 'string' ? JSON.stringify(value) : String(value);
  }

  /** The skeleton writes no streaming method. */
  findWrittenStreaming(): IMethodStreamingModel | null {
    return null;
  }

  /** {@inheritDoc PythonLayoutService.listWrittenResources} */
  listWrittenResources(model: ISdkModel): IWrittenResource[] {
    return this.pythonLayoutService.listWrittenResources(model);
  }

  /** {@inheritDoc PythonLayoutService.listWrittenMethods} */
  listWrittenMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return this.pythonLayoutService.listWrittenMethods(methods);
  }

  /**
   * Not yet listed (task 422): the writer now writes a webhooks resource (task 416), but the README
   * and `api.md` listing of its methods goes through this profile and is task 422's.
   */
  listWrittenWebhookMethods(): IWebhookUnwrapMethodModel[] {
    return [];
  }

  /** The written models one resource declares. */
  listWrittenModels(resourcePath: readonly string[], model: ISdkModel): IModelDefinition[] {
    return this.pythonLayoutService
      .listWrittenModels(model)
      .filter((definition) => definition.resourcePath.join('.') === resourcePath.join('.'));
  }

  /** The skeleton writes every model into `types/`, beside no models-only resource. */
  listModelOnlyResourcePaths(): Array<readonly string[]> {
    return [];
  }

  /** `types/<name>.py`, relative to the package. */
  toModelOnlyFilePath(resourcePath: readonly string[]): string {
    return `types/${resourcePath.join('_')}.py`;
  }

  /** The skeleton writes only JSON responses. */
  isStreamedResponseKind(): boolean {
    return false;
  }

  /** The skeleton writes only model responses. */
  findResponseBodyTypeName(): string | null {
    return null;
  }

  /** `client = Acme(\n    api_key=...,\n)`. */
  renderClientConstruction(
    variableName: string,
    clientClassName: string,
    optionArguments: readonly IRenderedArgument[],
  ): string {
    if (optionArguments.length === 0) {
      return `${variableName} = ${clientClassName}()`;
    }
    const lines = optionArguments.map(
      ({ name, valueSource, comment }) =>
        `    ${name}=${valueSource},${comment === null ? '' : `  # ${comment}`}`,
    );
    return `${variableName} = ${clientClassName}(\n${lines.join('\n')}\n)`;
  }

  /** `os.environ.get("NAME")`. */
  renderEnvironmentRead(variable: string): string {
    return `os.environ.get(${JSON.stringify(variable)})`;
  }

  /** Keyword arguments, `name="x", count=2`. */
  renderParamsObject(params: readonly IRenderedArgument[]): string {
    return params.map(({ name, valueSource }) => `${name}=${valueSource}`).join(', ');
  }

  /** `for item in client.cards.list():`. */
  renderIteration(itemName: string, iterableSource: string): string {
    return `for ${itemName} in ${iterableSource}:`;
  }

  /** `async for item in client.cards.list():`, the loop the async client's streams and pages take. */
  renderAsyncIteration(itemName: string, iterableSource: string): string {
    return `async for ${itemName} in ${iterableSource}:`;
  }

  /** Unreachable until task 422 writes `api.md`: `artefactSupport` keeps the artefact from being built. */
  renderApiMdTypes(filePath: string): string[] {
    throw new UnwritableSdkModelException(pythonTarget, `the types of ${filePath}`, 'api.md');
  }

  /** Unreachable until task 422 writes `api.md`: `artefactSupport` keeps the artefact from being built. */
  renderApiMdMethodLine(method: IMethodModel): string {
    throw new UnwritableSdkModelException(pythonTarget, `method ${method.name}`, 'api.md');
  }
}
