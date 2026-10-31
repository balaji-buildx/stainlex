import {
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import type { ResourceMethodService } from './resource-method.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Builds `src/resources/<resource>.ts` for each resource, and `src/resources/index.ts`, which
 * re-exports them, in the layout of lithic-node v0.143.0.
 *
 * @remarks
 * A resource file holds the resource class, then the models the resource declares, then its methods'
 * response types, then their params types, then a `declare namespace` re-exporting those types under
 * the class name. A model declared by another resource is imported from that resource's file. A
 * resource name with models but no resource (`$shared`) gets a file of its models alone. A model
 * excluded from TypeScript is not written, and a use of it is refused rather than left dangling.
 */
export class ResourceFileService {
  /**
   * @param typeScriptNamingService - names the class and the file.
   * @param typeDeclarationService - declares the models and params types.
   * @param resourceMethodService - writes the class's methods.
   * @param sourceFileRendererService - describes the import statements.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly resourceMethodService: ResourceMethodService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /**
   * Builds one resource's file.
   *
   * @param resource - the resource.
   * @param model - the SDK model, for the models the resource declares or uses.
   * @returns the source file at `src/resources/<kebab-name>.ts`.
   * @throws UnwritableSdkModelException when a written type uses a model excluded from TypeScript.
   */
  buildResourceFile(resource: IResourceModel, model: ISdkModel): ITypeScriptSourceFile {
    const className = this.typeScriptNamingService.toPascalCase(resource.name, model.casing);
    const typeDeclarations = [
      ...this.buildModelDeclarations(resource.name, model),
      ...this.buildResponseDeclarations(resource),
      ...this.buildParamsDeclarations(resource),
    ];
    return {
      path: this.toFilePath(resource.name),
      imports: [
        this.sourceFileRendererService.buildNamedImport('../core/resource', ['APIResource']),
        this.sourceFileRendererService.buildNamedImport('../core/api-promise', ['APIPromise']),
        this.sourceFileRendererService.buildNamedImport('../internal/request-options', [
          'RequestOptions',
        ]),
        ...this.buildModelImports(resource.name, this.listUsedModelNames(resource, model), model),
      ],
      declarations: [
        this.buildClassDeclaration(className, resource, model),
        ...typeDeclarations,
        this.buildNamespaceDeclaration(
          className,
          typeDeclarations
            .filter(({ kind }) => kind !== TypeScriptDeclarationKind.typeNamespace)
            .map((declaration) => declaration.name),
        ),
      ],
    };
  }

  /**
   * Builds a file for each resource name that declares models but is not a resource, such as
   * `$shared`: its models alone, at `src/resources/<kebab-name>.ts`.
   *
   * @param model - the SDK model.
   * @returns the files, in the order their first model comes.
   * @throws UnwritableSdkModelException when a model uses a model excluded from TypeScript, or a
   *   resource's file has the path.
   */
  buildModelOnlyFiles(model: ISdkModel): ITypeScriptSourceFile[] {
    return this.listModelOnlyResourceNames(model).map((resourceName) => ({
      path: this.claimModelOnlyPath(resourceName, model),
      imports: this.buildModelImports(
        resourceName,
        this.listWrittenModels(resourceName, model).flatMap((definition) =>
          this.listDefinitionModelNames(definition),
        ),
        model,
      ),
      declarations: this.buildModelDeclarations(resourceName, model),
    }));
  }

  /**
   * Builds `src/resources/index.ts`: one re-export per resource of its class and its types, then
   * one per models-only file of its models.
   *
   * @param model - the SDK model.
   * @returns the source file.
   */
  buildResourceIndexFile(model: ISdkModel): ITypeScriptSourceFile {
    const resourceExports = model.resources.map((resource) =>
      this.buildIndexExport(resource.name, [
        this.typeScriptNamingService.toPascalCase(resource.name, model.casing),
        ...this.listTypeNames(resource, model).map((typeName) => `type ${typeName}`),
      ]),
    );
    const modelOnlyExports = this.listModelOnlyResourceNames(model).map((resourceName) =>
      this.buildIndexExport(
        resourceName,
        this.listWrittenModels(resourceName, model).map(({ name }) => `type ${name}`),
      ),
    );
    return {
      path: 'src/resources/index.ts',
      imports: [...resourceExports, ...modelOnlyExports],
      declarations: [],
    };
  }

  /**
   * The path of a models-only file, refusing one a resource's file already has (a resource named
   * `shared` beside `$shared`'s models), which would otherwise overwrite one with the other.
   */
  private claimModelOnlyPath(resourceName: string, model: ISdkModel): string {
    const path = this.toFilePath(resourceName);
    const resource = model.resources.find(({ name }) => this.toFilePath(name) === path);
    if (resource !== undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `the models of ${resourceName}`,
        `they would be written to ${path}, which is the file of resource ${resource.name}`,
      );
    }
    return path;
  }

  /** Re-exports some bindings of one resource name's file. */
  private buildIndexExport(resourceName: string, bindings: readonly string[]): ITypeScriptImport {
    return {
      ...this.sourceFileRendererService.buildNamedImport(
        `./${this.typeScriptNamingService.toFileName(resourceName)}`,
        [...bindings],
      ),
      isReExport: true,
    };
  }

  /** The path of one resource name's file. */
  private toFilePath(resourceName: string): string {
    return `src/resources/${this.typeScriptNamingService.toFileName(resourceName)}.ts`;
  }

  /**
   * Names every type a resource's file exports: its models, then its response types, then its
   * params types.
   */
  private listTypeNames(resource: IResourceModel, model: ISdkModel): string[] {
    return [
      ...this.listWrittenModels(resource.name, model).map((definition) => definition.name),
      ...resource.methods.flatMap((method) =>
        method.responseTypeName === null ? [] : [method.responseTypeName],
      ),
      ...resource.methods.flatMap((method) =>
        method.paramsTypeName === null ? [] : [method.paramsTypeName],
      ),
    ];
  }

  /** Lists the resource names that declare written models but are not resources, in model order. */
  private listModelOnlyResourceNames(model: ISdkModel): string[] {
    const resourceNames = model.resources.map(({ name }) => name);
    const modelResourceNames = model.models
      .filter((definition) => !definition.excludedTargets.includes(typescriptTarget))
      .map(({ resourceName }) => resourceName)
      .filter((resourceName) => !resourceNames.includes(resourceName));
    return [...new Set(modelResourceNames)];
  }

  /**
   * Lists the models a resource name declares that TypeScript writes, in the SDK model's order: a
   * model whose `excludedTargets` names `typescript` is not written.
   */
  private listWrittenModels(resourceName: string, model: ISdkModel): IModelDefinition[] {
    return model.models.filter(
      (definition) =>
        definition.resourceName === resourceName &&
        !definition.excludedTargets.includes(typescriptTarget),
    );
  }

  /** Declares the models a resource name declares that TypeScript writes. */
  private buildModelDeclarations(resourceName: string, model: ISdkModel): ITypeScriptDeclaration[] {
    return this.listWrittenModels(resourceName, model).flatMap((definition) => [
      this.typeDeclarationService.buildModelDeclaration(definition),
      ...this.typeDeclarationService.buildNestedNamespaces(definition.name, definition.properties),
    ]);
  }

  /**
   * Declares the response type of every method whose response has an inferred name.
   */
  private buildResponseDeclarations(resource: IResourceModel): ITypeScriptDeclaration[] {
    return resource.methods.flatMap(({ responseTypeName, responseType }) =>
      responseTypeName === null || responseType === null
        ? []
        : [
            this.typeDeclarationService.buildResponseDeclaration(responseTypeName, responseType),
            ...(responseType.kind === TypeReferenceKind.object
              ? this.typeDeclarationService.buildNestedNamespaces(
                  responseTypeName,
                  responseType.properties,
                )
              : []),
          ],
    );
  }

  /**
   * Declares the params type of every method that has one.
   */
  private buildParamsDeclarations(resource: IResourceModel): ITypeScriptDeclaration[] {
    return resource.methods.flatMap(({ paramsTypeName, parameters }) => {
      if (paramsTypeName === null) {
        return [];
      }
      const fields = parameters.filter((parameter) => !parameter.isPositional);
      return [
        this.typeDeclarationService.buildParamsDeclaration(paramsTypeName, fields),
        ...this.typeDeclarationService.buildNestedNamespaces(
          paramsTypeName,
          fields.map(({ wireName, type, isRequired }) => ({
            wireName,
            type,
            isRequired,
            description: null,
          })),
        ),
      ];
    });
  }

  /** Lists every model a resource's file uses: in its models, its responses and its params. */
  private listUsedModelNames(resource: IResourceModel, model: ISdkModel): string[] {
    return [
      ...this.listWrittenModels(resource.name, model).flatMap((definition) =>
        this.listDefinitionModelNames(definition),
      ),
      ...resource.methods.flatMap((method) => [
        ...(method.responseType === null
          ? []
          : this.typeDeclarationService.listModelNames(method.responseType)),
        ...method.parameters.flatMap((parameter) =>
          this.typeDeclarationService.listModelNames(parameter.type),
        ),
      ]),
    ];
  }

  /** Lists the models one model's declaration uses: the model it aliases, or its fields' types. */
  private listDefinitionModelNames(definition: IModelDefinition): string[] {
    return [
      ...(definition.aliasOf === null ? [] : [definition.aliasOf]),
      ...definition.composedModels.map(({ name }) => name),
      ...definition.properties.flatMap((property) =>
        this.typeDeclarationService.listModelNames(property.type),
      ),
    ];
  }

  /**
   * Imports, by name, every used model another file declares, and refuses a use of a model
   * TypeScript does not write, which would otherwise name a type that does not exist.
   */
  private buildModelImports(
    resourceName: string,
    usedModelNames: readonly string[],
    model: ISdkModel,
  ): ITypeScriptImport[] {
    const importedByResource = new Map<string, Set<string>>();
    for (const modelName of usedModelNames) {
      const definition = model.models.find(({ name }) => name === modelName);
      if (definition?.excludedTargets.includes(typescriptTarget) === true) {
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `model ${modelName}`,
          `it is excluded from typescript (skip, only or an x-stainless skip) but ${resourceName} uses it; writing it inline instead is not supported yet`,
        );
      }
      if (definition !== undefined && definition.resourceName !== resourceName) {
        const names = importedByResource.get(definition.resourceName) ?? new Set<string>();
        importedByResource.set(definition.resourceName, names.add(modelName));
      }
    }
    return [...importedByResource].map(([declaringResource, names]) => ({
      ...this.sourceFileRendererService.buildNamedImport(
        `./${this.typeScriptNamingService.toFileName(declaringResource)}`,
        [...names],
      ),
      isTypeOnly: true,
    }));
  }

  /**
   * Declares the resource class, one method member per SDK method.
   */
  private buildClassDeclaration(
    className: string,
    resource: IResourceModel,
    model: ISdkModel,
  ): ITypeScriptDeclaration {
    return {
      kind: TypeScriptDeclarationKind.class,
      name: className,
      isExported: true,
      docComment: null,
      heritage: 'APIResource',
      members: resource.methods.map((method) =>
        this.resourceMethodService.buildMethodMember(resource.name, method, model.casing),
      ),
      initializer: null,
    };
  }

  /**
   * Declares the namespace that re-exports the resource's types under its class name, so
   * `Accounts.Account` names the same type as `Account`.
   */
  private buildNamespaceDeclaration(
    className: string,
    typeNames: readonly string[],
  ): ITypeScriptDeclaration {
    const exported = typeNames.map((typeName) => `type ${typeName} as ${typeName}`).join(', ');
    return {
      kind: TypeScriptDeclarationKind.namespace,
      name: className,
      isExported: true,
      docComment: null,
      heritage: null,
      members: [{ docComment: null, code: `export { ${exported} };` }],
      initializer: null,
    };
  }
}
