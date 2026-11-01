import type { IJsonObject, JsonValue } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiModelExtension, SpecPointerService } from '@stainlex/openapi';

import {
  modelExtensionKeyRules,
  notYetHonouredModelExtensionKeys,
} from '../constants/model-extension-key-rules.constant.js';
import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IModelDeclarationSource } from '../interfaces/i-model-declaration-source.js';
import type { ModelAttributeService } from './model-attribute.service.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/** Where a component schema sits: `#/components/schemas/<name>`. */
const componentSchemasSegments = ['components', 'schemas'];

/** An `x-stainless-model` path: `<resource>.<model>`, the resource possibly `$shared`. */
const modelPathPattern = /^([^.\s]+)\.([^.\s]+)$/;

/**
 * Reads the models a spec declares with `x-stainless-model` on its component schemas (F7, F8).
 *
 * @remarks
 * - The value is `<resource>.<model>`, or a mapping of `path` and the keys of a config model object
 *   (`openapi_uri` aside: the schema the extension sits on is the model's).
 * - The mapping is checked key by key: a value of the wrong shape is `Model/XStainlessInvalidSyntax`
 *   and the extension is ignored; a key it does not take is `Config/UndocumentedKey`; `deduplicate`
 *   and `force_params_generation` are `Config/NotYetHonoured`, as in the config. Those keys are left
 *   out, never silently read.
 * - A path that is not `<resource>.<model>` is `Model/XStainlessInvalidSyntax`; a resource the config
 *   lacks (other than `$shared`) is `Model/XStainlessInvalid`.
 * - Schemas are read in the order the spec writes them, never in object key order (P3).
 */
export class ModelExtensionService {
  /**
   * @param specPointerService - writes and locates the extension's pointers.
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   * @param modelAttributeService - reports a malformed model extension.
   * @param targetAttributeService - reads the checked mapping's text, list and deprecation values.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly modelAttributeService: ModelAttributeService,
    private readonly targetAttributeService: TargetAttributeService,
  ) {}

  /**
   * Lists the component schemas that declare themselves a model, in spec order.
   *
   * @param context - the spec, the config's key order and the collector.
   * @param configModels - the models the config declares: one the spec declares under the same
   *   resource and name adds nothing, the config wins with `Model/DuplicateDefinition` (Warning),
   *   or `Model/DuplicateName` (Error) when the config's is another schema.
   * @returns each declaration, its `openapi_uri` the schema it sits on.
   */
  listSpecDeclarations(
    context: IModelDeclarationContext,
    configModels: readonly IDeclaredModel[],
  ): IModelDeclarationSource[] {
    const schemas = context.spec.document.components?.schemas ?? {};
    return this.orderBySpecPosition(Object.keys(schemas), context).flatMap((schemaName) => {
      const extension = schemas[schemaName]?.['x-stainless-model'];
      const source =
        extension === undefined ? null : this.readModelExtension(schemaName, extension, context);
      const configModel = configModels.find(
        ({ resourceName, configName }) =>
          resourceName === source?.resourceName && configName === source.configName,
      );
      if (source !== null && configModel !== undefined) {
        this.reportDeclaredInConfig(schemaName, configModel, context);
      }
      return source === null || configModel !== undefined ? [] : [source];
    });
  }

  /**
   * Reports a model the config and the spec's `x-stainless-model` both declare, the config's
   * declaration winning (F8): `Model/DuplicateDefinition` (Warning) when both name this schema,
   * `Model/DuplicateName` (Error) when the config gives the name to another schema.
   */
  private reportDeclaredInConfig(
    schemaName: string,
    configModel: IDeclaredModel,
    context: IModelDeclarationContext,
  ): void {
    const ownReference = `#/${[...componentSchemasSegments, schemaName].join('/')}`;
    const isSameSchema = configModel.reference === ownReference;
    const modelPath = `${configModel.resourceName}.${configModel.configName}`;
    this.schemaDiagnosticService.report(context, {
      code: isSameSchema ? 'Model/DuplicateDefinition' : 'Model/DuplicateName',
      severity: isSameSchema ? DiagnosticSeverity.warning : DiagnosticSeverity.error,
      message: isSameSchema
        ? `${modelPath} is declared on ${schemaName} by x-stainless-model and in the config, so the config's declaration is used.`
        : `${modelPath} is declared on ${schemaName} by x-stainless-model, but the config gives that name to ${configModel.reference ?? 'an alias'}, so this declaration is skipped.`,
      jsonPointer: this.specPointerService.format([
        ...componentSchemasSegments,
        schemaName,
        'x-stainless-model',
      ]),
      fix: 'Remove the x-stainless-model, or the config entry.',
    });
  }

  /**
   * Orders component schema names as the spec writes them: by the file each is read from, in load
   * order, then by line and column. Object key order cannot say this, because JavaScript lists
   * integer-like names such as `'200'` first (P3).
   */
  private orderBySpecPosition(
    schemaNames: readonly string[],
    context: IModelDeclarationContext,
  ): string[] {
    const { sourceFiles, positions } = context.spec;
    const rankOf = (schemaName: string): readonly number[] => {
      const pointer = this.specPointerService.format([...componentSchemasSegments, schemaName]);
      const location = positions.positionOf(pointer);
      const fileIndex = sourceFiles.findIndex(({ path }) => path === location?.file);
      return [
        fileIndex === -1 ? sourceFiles.length : fileIndex,
        location?.line ?? 0,
        location?.column ?? 0,
      ];
    };
    const ranked = schemaNames.map((schemaName) => ({ schemaName, rank: rankOf(schemaName) }));
    return ranked
      .sort((left, right) => {
        const index = left.rank.findIndex((part, position) => part !== right.rank[position]);
        return index === -1 ? 0 : (left.rank[index] ?? 0) - (right.rank[index] ?? 0);
      })
      .map(({ schemaName }) => schemaName);
  }

  /**
   * Reads one schema's `x-stainless-model`.
   *
   * @returns the declaration, or `null` when it is malformed or names a resource the config lacks.
   */
  private readModelExtension(
    schemaName: string,
    extension: JsonValue,
    context: IModelDeclarationContext,
  ): IModelDeclarationSource | null {
    const segments = [...componentSchemasSegments, schemaName];
    const jsonPointer = this.specPointerService.format([...segments, 'x-stainless-model']);
    const checked =
      typeof extension === 'string'
        ? { path: extension }
        : this.readExtensionObject(extension, jsonPointer, context);
    const modelPath =
      checked === null ? null : this.parseModelPath(checked.path, jsonPointer, context);
    if (checked === null || modelPath === null) {
      return null;
    }
    const [resourceName, configName] = modelPath;
    return this.isDeclarableResource(resourceName, jsonPointer, context)
      ? {
          resourceName,
          configName,
          modelConfig: { ...checked, openapi_uri: `#${this.specPointerService.format(segments)}` },
          location: this.specPointerService.locateNode(context.spec.positions, jsonPointer),
        }
      : null;
  }

  /**
   * Checks the mapping form and keeps the keys the SDK model reads.
   *
   * @returns its `path` and honoured model keys, or `null` when it is not a mapping or a value has
   *   the wrong shape.
   */
  private readExtensionObject(
    extension: JsonValue,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): IOpenApiModelExtension | null {
    if (!this.isJsonObject(extension)) {
      this.modelAttributeService.reportInvalidSyntax(
        jsonPointer,
        'x-stainless-model must be a string or a mapping',
        context,
      );
      return null;
    }
    const entries = Object.entries(extension);
    const [misshapen] = entries.flatMap(([key, value]) => {
      const rule = modelExtensionKeyRules[key];
      return rule === undefined || rule.isSatisfiedBy(value) ? [] : [{ key, rule }];
    });
    if (misshapen !== undefined) {
      this.modelAttributeService.reportInvalidSyntax(
        `${jsonPointer}/${misshapen.key}`,
        `x-stainless-model.${misshapen.key} must be ${misshapen.rule.description}`,
        context,
      );
      return null;
    }
    entries.forEach(([key]) => {
      this.reportUnreadKey(key, `${jsonPointer}/${key}`, context);
    });
    return this.toModelExtension(extension);
  }

  /** Reports an `x-stainless-model` key the SDK model does not read: unknown, or not yet honoured. */
  private reportUnreadKey(
    key: string,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): void {
    if (modelExtensionKeyRules[key] === undefined) {
      this.schemaDiagnosticService.report(context, {
        code: 'Config/UndocumentedKey',
        severity: DiagnosticSeverity.warning,
        message: `${key} is not a key of x-stainless-model, so it is ignored.`,
        jsonPointer,
        fix: `Use one of: ${Object.keys(modelExtensionKeyRules).join(', ')}.`,
      });
    } else if (notYetHonouredModelExtensionKeys.includes(key)) {
      this.schemaDiagnosticService.report(context, {
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.error,
        message: `x-stainless-model.${key} is not honoured yet (F7); it would change the generated models.`,
        jsonPointer,
        fix: null,
      });
    }
  }

  /** Reads the honoured keys of a checked mapping, whose values have their shapes. */
  private toModelExtension(value: IJsonObject): IOpenApiModelExtension {
    const { type, force_generation: forceGeneration, skip } = value;
    return {
      path: this.targetAttributeService.readText(value.path),
      type: type === 'model' || type === 'alias' ? type : undefined,
      to: this.targetAttributeService.readText(value.to),
      param_model: this.targetAttributeService.readText(value.param_model),
      force_generation: typeof forceGeneration === 'boolean' ? forceGeneration : undefined,
      deprecated: this.targetAttributeService.readDeprecated(value.deprecated),
      skip: typeof skip === 'boolean' ? skip : this.targetAttributeService.readTextList(skip),
      only: this.targetAttributeService.readTextList(value.only),
    };
  }

  /**
   * Splits a path into its resource and model names, reporting one that is not
   * `<resource>.<model>`.
   */
  private parseModelPath(
    path: string | undefined,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): [string, string] | null {
    const match = path === undefined ? null : modelPathPattern.exec(path);
    const [, resourceName, configName] = match ?? [];
    if (resourceName === undefined || configName === undefined) {
      this.modelAttributeService.reportInvalidSyntax(
        jsonPointer,
        'x-stainless-model must be "<resource>.<model>", or an object with that path',
        context,
      );
      return null;
    }
    return [resourceName, configName];
  }

  /**
   * Whether a model may be declared under a resource: one the config has, or `$shared`; another is
   * `Model/XStainlessInvalid`.
   */
  private isDeclarableResource(
    resourceName: string,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): boolean {
    const isDeclarable =
      resourceName === '$shared' ||
      context.keyOrder.listChildNames(['resources']).includes(resourceName);
    if (!isDeclarable) {
      this.schemaDiagnosticService.report(context, {
        code: 'Model/XStainlessInvalid',
        severity: DiagnosticSeverity.error,
        message: `x-stainless-model names the resource ${resourceName}, which the config does not have.`,
        jsonPointer,
        fix: `Add ${resourceName} under resources, or name a resource the config has.`,
      });
    }
    return isDeclarable;
  }

  private isJsonObject(value: JsonValue): value is IJsonObject {
    return typeof value === 'object' && value !== null && !this.isJsonArray(value);
  }

  private isJsonArray(value: JsonValue): value is readonly JsonValue[] {
    return Array.isArray(value);
  }
}
