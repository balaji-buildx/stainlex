import {
  type IClientSettingsConfig,
  type IJsonObject,
  type IMethodConfig,
  type IModelConfig,
  type IPaginationSchemeConfig,
  type IResourceConfig,
  type IStainlessConfig,
  type ITargetsConfig,
  typescriptTarget,
} from '@stainlex/config';
import { toPropertySnakeName } from '@stainlex/sdk-model';
import type { IYamlComment, YamlEditService } from '@stainlex/source-positions';

import { initRuleIds, modelRuleIdPrefix } from '../constants/init-rule-ids.constant.js';
import type { IAuthGuess } from '../interfaces/i-auth-guess.js';
import type { IGuessedModel } from '../interfaces/i-guessed-model.js';
import type { IGuessedPaginationScheme } from '../interfaces/i-guessed-pagination-scheme.js';
import type { IInitEmitContext } from '../interfaces/i-init-emit-context.js';
import type { IInitEmitInput } from '../interfaces/i-init-emit-input.js';
import type { IModelResource } from '../interfaces/i-model-resource.js';
import type { INamedMethod } from '../interfaces/i-named-method.js';
import type { INamedResource } from '../interfaces/i-named-resource.js';
import type { IPaginationFieldGuess } from '../interfaces/i-pagination-field-guess.js';

/** The extension that gives a pagination fragment its purpose (F13). */
const paginationPropertyKey = 'x-stainless-pagination-property';

/** The purpose of the response field that holds the page's items. */
const itemsPurpose = 'items';

/** The models-only resource, and the resource that holds the methods on the client itself (F6, F7). */
const sharedResourceName = '$shared';
const clientResourceName = '$client';

/**
 * Writes the first config `init` proposes (F9), as YAML with a `# init: <rule id>` comment above every
 * guessed block.
 *
 * @remarks
 * - The config is built as a typed `IStainlessConfig`, so every key written is one the config schema
 *   models; nothing here invents a key. It is printed by `YamlEditService.stringify`, the repo's one
 *   YAML writer: two-space indent, no folding, LF.
 * - Two details are stainlex's own choices (F9 note, 2026-11-11): `organization.name` is the `--org`
 *   value or `info.title`, and `targets.typescript.package_name`, which the schema requires, is that
 *   name in kebab-case. No other target gets a `package_name`.
 * - Key order is the order of the guesses, which are already in code-point or walk order, so two runs
 *   give the same bytes. A key a JavaScript object reorders (an integer-like one) prints where the
 *   object holds it, still the same on every run.
 */
export class InitYamlEmitterService {
  /**
   * @param yamlEditService - prints the config and its comments.
   */
  public constructor(private readonly yamlEditService: YamlEditService) {}

  /**
   * Builds and prints the config.
   *
   * @param input - the guesses, and the assist providers to ask for extra comments.
   * @returns the YAML text. Two runs over the same input give the same bytes, and the assist
   *   providers add comment lines only.
   */
  public emit(input: IInitEmitInput): string {
    const comments: IYamlComment[] = [];
    const config = this.buildConfig(input, comments);
    const assistComments = input.assistProviders.flatMap((provider) =>
      provider.suggestComments(config),
    );
    return this.yamlEditService.stringify(config, [...comments, ...assistComments]);
  }

  /** The config, its blocks in the order F9 lists them; `comments` receives one per block. */
  private buildConfig(input: IInitEmitInput, comments: IYamlComment[]): IStainlessConfig {
    const { auth } = input;
    const context: IInitEmitContext = {
      comments,
      unmatchedMethodPaths: new Set(input.pagination.unmatchedMethodPaths),
    };
    const note = (segments: string[], ruleId: string): void => {
      comments.push({ segments, text: `init: ${ruleId}` });
    };
    note(['organization'], initRuleIds.organization);
    note(['edition'], initRuleIds.edition);
    note(['targets'], initRuleIds.targets);
    return {
      organization: { name: input.organizationName },
      edition: auth.editions.topLevel,
      ...this.buildEnvironments(auth, context),
      ...this.buildClientSettings(auth, context),
      targets: this.buildTargets(input),
      ...this.buildPagination(input.pagination.schemes, context),
      resources: this.buildResources(input, context),
    };
  }

  /** `environments`, left out when the spec lists no server. */
  private buildEnvironments(
    auth: IAuthGuess,
    context: IInitEmitContext,
  ): Pick<IStainlessConfig, 'environments'> {
    if (Object.keys(auth.environments).length === 0) {
      return {};
    }
    context.comments.push({
      segments: ['environments'],
      text: `init: ${initRuleIds.environments}`,
    });
    return { environments: auth.environments };
  }

  /** `client_settings.opts`, left out when there is no option; each option notes where it came from. */
  private buildClientSettings(
    auth: IAuthGuess,
    context: IInitEmitContext,
  ): { client_settings?: IClientSettingsConfig } {
    const optionNames = Object.keys(auth.clientOptions);
    if (optionNames.length === 0) {
      return {};
    }
    context.comments.push({
      segments: ['client_settings'],
      text: `init: ${initRuleIds.clientOptions}`,
    });
    for (const name of optionNames) {
      context.comments.push({
        segments: ['client_settings', 'opts', name],
        text: `init: ${
          auth.clientOptions[name]?.auth === undefined
            ? initRuleIds.serverVariableOption
            : initRuleIds.securitySchemeOption
        }`,
      });
    }
    return { client_settings: { opts: auth.clientOptions } };
  }

  /** One target per shipped writer with its newest verified edition; only TypeScript needs a package name. */
  private buildTargets(input: IInitEmitInput): ITargetsConfig {
    const packageName = toPropertySnakeName(input.organizationName).replaceAll('_', '-');
    return Object.fromEntries(
      input.auth.editions.byTarget.map(({ target, edition }) => [
        target,
        target === typescriptTarget ? { package_name: packageName, edition } : { edition },
      ]),
    );
  }

  /** `pagination` as the list form, left out when no list fits a scheme. */
  private buildPagination(
    schemes: readonly IGuessedPaginationScheme[],
    context: IInitEmitContext,
  ): { pagination?: IPaginationSchemeConfig[] } {
    if (schemes.length === 0) {
      return {};
    }
    context.comments.push({ segments: ['pagination'], text: `init: ${initRuleIds.pagination}` });
    return {
      pagination: schemes.map((scheme) => ({
        name: scheme.name,
        type: scheme.type,
        request: this.toFragments(scheme.request, []),
        response: this.toFragments(scheme.response, scheme.response.filter(isItemField)),
      })),
    };
  }

  /**
   * The fields as an OpenAPI-style property map. Item fields sit under the items array's
   * `items.properties`, the only place F13 reads them.
   */
  private toFragments(
    fields: readonly IPaginationFieldGuess[],
    itemFields: readonly IPaginationFieldGuess[],
  ): IJsonObject {
    return Object.fromEntries(
      fields
        .filter((field) => !field.isItemField)
        .map((field) => [
          field.name,
          {
            ...this.toFragment(field),
            ...(field.purpose === itemsPurpose && itemFields.length > 0
              ? {
                  items: {
                    type: 'object',
                    properties: Object.fromEntries(
                      itemFields.map((itemField) => [itemField.name, this.toFragment(itemField)]),
                    ),
                  },
                }
              : {}),
          },
        ]),
    );
  }

  /** One field: its JSON type and its purpose. */
  private toFragment(field: IPaginationFieldGuess): IJsonObject {
    return {
      type: field.schemaType,
      [paginationPropertyKey]: { purpose: field.purpose },
    };
  }

  /** `resources`: `$shared`, then `$client`, then the guessed resources, each only when it has content. */
  private buildResources(
    input: IInitEmitInput,
    context: IInitEmitContext,
  ): Record<string, IResourceConfig> {
    const resources: Record<string, IResourceConfig> = {};
    if (input.models.shared.length > 0) {
      resources[sharedResourceName] = {
        models: this.buildModels(input.models.shared, ['resources', sharedResourceName], context),
      };
      context.comments.push({
        segments: ['resources', sharedResourceName],
        text: `init: ${initRuleIds.sharedModels}`,
      });
    }
    if (input.methods.topLevelMethods.length > 0) {
      resources[clientResourceName] = {
        methods: this.buildMethods(
          input.methods.topLevelMethods,
          ['resources', clientResourceName],
          [],
          context,
        ),
      };
      context.comments.push({
        segments: ['resources', clientResourceName],
        text: `init: ${initRuleIds.clientMethods}`,
      });
    }
    for (const resource of input.methods.resources) {
      const modelResource = input.models.resources.find(({ name }) => name === resource.name);
      resources[resource.name] = this.buildResource(resource, modelResource, [], context);
    }
    return resources;
  }

  /**
   * One resource, with its models, methods and subresources; `parents` are the resource names above it.
   */
  private buildResource(
    resource: INamedResource,
    modelResource: IModelResource | undefined,
    parents: readonly string[],
    context: IInitEmitContext,
  ): IResourceConfig {
    const names = [...parents, resource.name];
    const configSegments = names.flatMap((name, index) =>
      index === 0 ? ['resources', name] : ['subresources', name],
    );
    context.comments.push({ segments: configSegments, text: `init: ${initRuleIds.resource}` });
    const models = modelResource?.models ?? [];
    const subresources: Record<string, IResourceConfig> = {};
    for (const subresource of resource.subresources) {
      subresources[subresource.name] = this.buildResource(
        subresource,
        modelResource?.subresources.find(({ name }) => name === subresource.name),
        names,
        context,
      );
    }
    return {
      ...(models.length > 0 ? { models: this.buildModels(models, configSegments, context) } : {}),
      ...(resource.methods.length > 0
        ? { methods: this.buildMethods(resource.methods, configSegments, names, context) }
        : {}),
      ...(resource.subresources.length > 0 ? { subresources } : {}),
    };
  }

  /** The models map, each model a schema reference noting the rule that declared it. */
  private buildModels(
    models: readonly IGuessedModel[],
    ownerSegments: readonly string[],
    context: IInitEmitContext,
  ): Record<string, string | IModelConfig> {
    for (const model of models) {
      context.comments.push({
        segments: [...ownerSegments, 'models', model.name],
        text: `init: ${modelRuleIdPrefix}${model.source}`,
      });
    }
    return Object.fromEntries(models.map((model) => [model.name, model.reference]));
  }

  /**
   * The methods map. A method is the shorthand `"<verb> <path>"`; one whose list fits no scheme is the
   * object form with `paginated: true`, so F13's pass reports it.
   *
   * @param resourceNames - the resource names down to this one, empty for `$client`; they spell the
   *   dotted path the pagination guess lists unmatched methods by.
   */
  private buildMethods(
    methods: readonly INamedMethod[],
    ownerSegments: readonly string[],
    resourceNames: readonly string[],
    context: IInitEmitContext,
  ): Record<string, string | IMethodConfig> {
    context.comments.push({
      segments: [...ownerSegments, 'methods'],
      text: `init: ${initRuleIds.methods}`,
    });
    const entries = methods.map(({ name, operation }): [string, string | IMethodConfig] => {
      const endpoint = `${operation.method} ${operation.path}`;
      if (!context.unmatchedMethodPaths.has([...resourceNames, name].join('.'))) {
        return [name, endpoint];
      }
      context.comments.push({
        segments: [...ownerSegments, 'methods', name],
        text: `init: ${initRuleIds.unmatchedList}`,
      });
      return [name, { endpoint, paginated: true }];
    });
    return Object.fromEntries(entries);
  }
}

/** Whether a pagination field sits on each item. */
function isItemField(field: IPaginationFieldGuess): boolean {
  return field.isItemField;
}
