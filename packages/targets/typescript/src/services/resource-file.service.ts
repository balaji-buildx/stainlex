import type { IModelDefinition, IResourceModel, ISdkModel } from '@stainlex/sdk-model';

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
 * params types, then a `declare namespace` re-exporting those types under the class name. A model
 * declared by another resource is imported from that resource's file.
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
   */
  buildResourceFile(resource: IResourceModel, model: ISdkModel): ITypeScriptSourceFile {
    const className = this.typeScriptNamingService.toPascalCase(resource.name);
    const typeDeclarations = [
      ...this.listDeclaredModels(resource, model).map((definition) =>
        this.typeDeclarationService.buildModelDeclaration(definition),
      ),
      ...this.buildParamsDeclarations(resource),
    ];
    return {
      path: `src/resources/${this.typeScriptNamingService.toFileName(resource.name)}.ts`,
      imports: [
        this.sourceFileRendererService.buildNamedImport('../core/resource', ['APIResource']),
        this.sourceFileRendererService.buildNamedImport('../core/api-promise', ['APIPromise']),
        this.sourceFileRendererService.buildNamedImport('../internal/request-options', [
          'RequestOptions',
        ]),
        ...this.buildModelImports(resource, model),
      ],
      declarations: [
        this.buildClassDeclaration(className, resource),
        ...typeDeclarations,
        this.buildNamespaceDeclaration(
          className,
          typeDeclarations.map((declaration) => declaration.name),
        ),
      ],
    };
  }

  /**
   * Builds `src/resources/index.ts`: one re-export per resource of its class and its types.
   *
   * @param model - the SDK model.
   * @returns the source file.
   */
  buildResourceIndexFile(model: ISdkModel): ITypeScriptSourceFile {
    return {
      path: 'src/resources/index.ts',
      imports: model.resources.map((resource) => ({
        ...this.sourceFileRendererService.buildNamedImport(
          `./${this.typeScriptNamingService.toFileName(resource.name)}`,
          [
            this.typeScriptNamingService.toPascalCase(resource.name),
            ...this.listTypeNames(resource, model).map((typeName) => `type ${typeName}`),
          ],
        ),
        isReExport: true,
      })),
      declarations: [],
    };
  }

  /**
   * Names every type a resource's file exports: its models, then its params types.
   */
  private listTypeNames(resource: IResourceModel, model: ISdkModel): string[] {
    return [
      ...this.listDeclaredModels(resource, model).map((definition) => definition.name),
      ...resource.methods.flatMap((method) =>
        method.paramsTypeName === null ? [] : [method.paramsTypeName],
      ),
    ];
  }

  /**
   * Lists the models declared under this resource, in the SDK model's order.
   */
  private listDeclaredModels(resource: IResourceModel, model: ISdkModel): IModelDefinition[] {
    return model.models.filter((definition) => definition.resourceName === resource.name);
  }

  /**
   * Declares the params type of every method that has one.
   */
  private buildParamsDeclarations(resource: IResourceModel): ITypeScriptDeclaration[] {
    return resource.methods.flatMap((method) =>
      method.paramsTypeName === null
        ? []
        : [
            this.typeDeclarationService.buildParamsDeclaration(
              method.paramsTypeName,
              method.parameters.filter((parameter) => !parameter.isPositional),
            ),
          ],
    );
  }

  /**
   * Imports, by name, every model this resource's methods use that another resource declares.
   */
  private buildModelImports(resource: IResourceModel, model: ISdkModel): ITypeScriptImport[] {
    const declaringResourceByModel = new Map(
      model.models.map((definition) => [definition.name, definition.resourceName]),
    );
    const usedModelNames = resource.methods.flatMap((method) => [
      ...(method.responseType === null
        ? []
        : this.typeDeclarationService.listModelNames(method.responseType)),
      ...method.parameters.flatMap((parameter) =>
        this.typeDeclarationService.listModelNames(parameter.type),
      ),
    ]);
    const importedByResource = new Map<string, Set<string>>();
    for (const modelName of usedModelNames) {
      const declaringResource = declaringResourceByModel.get(modelName);
      if (declaringResource !== undefined && declaringResource !== resource.name) {
        const names = importedByResource.get(declaringResource) ?? new Set<string>();
        importedByResource.set(declaringResource, names.add(modelName));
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
  ): ITypeScriptDeclaration {
    return {
      kind: TypeScriptDeclarationKind.class,
      name: className,
      isExported: true,
      docComment: null,
      heritage: 'APIResource',
      members: resource.methods.map((method) =>
        this.resourceMethodService.buildMethodMember(resource.name, method),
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
