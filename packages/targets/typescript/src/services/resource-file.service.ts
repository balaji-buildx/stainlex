import type { IMethodModel, ISdkModel } from '@stainlex/sdk-model';

import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import { type ResourceLayoutService, topLevelFilePath } from './resource-layout.service.js';
import type { ResourceMethodService } from './resource-method.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { ResourceTypeDeclarationService } from './resource-type-declaration.service.js';

/** The client file, which imports the types of the methods that sit on the client. */
const clientFilePath = 'src/client.ts';

/**
 * Builds each written resource's file, the models-only files and `src/resources/top-level.ts`, in
 * the layout of a Stainless SDK (`ResourceLayoutService` places them).
 *
 * @remarks
 * A resource file holds the resource class, then the models the resource declares, then its methods'
 * response types, then their params types, then a `declare namespace` re-exporting those types under
 * the class name. The class carries one property per written sub-resource
 * (`cards: CardsAPI.Cards = new CardsAPI.Cards(this._client)`) before its methods, and the
 * resource's description and deprecation as its doc comment. An alias method reuses its target's
 * types, so they are declared once, by the target.
 *
 * A model declared by another resource is imported from that resource's file. A resource name with
 * models but no written resource (`$shared`) gets a file of its models alone. A model excluded from
 * TypeScript is not written, and a use of it is refused rather than left dangling. The types of the
 * client's own methods go in `top-level.ts`, which the client imports (UNCONFIRMED, D38: the file
 * name follows Stainless SDKs such as lithic-node, which the wiki does not record).
 */
export class ResourceFileService {
  /**
   * @param resourceLayoutService - says what is written and where, and writes import specifiers.
   * @param resourceTypeDeclarationService - declares the file's models and method types.
   * @param resourceMethodService - writes the class's methods and doc comment.
   * @param sourceFileRendererService - describes the import statements.
   */
  constructor(
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly resourceTypeDeclarationService: ResourceTypeDeclarationService,
    private readonly resourceMethodService: ResourceMethodService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /**
   * Builds one written resource's file.
   *
   * @param location - the resource and where it goes.
   * @param locations - every written resource, for its sub-resources' files.
   * @param model - the SDK model, for the models the resource declares or uses.
   * @returns the source file at the location's path.
   * @throws UnwritableSdkModelException when a written type uses a model excluded from TypeScript.
   */
  buildResourceFile(
    location: IResourceLocation,
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): ITypeScriptSourceFile {
    const { filePath, resource } = location;
    const ownModelsName = location.names.length === 1 ? resource.name : null;
    const methods = this.resourceLayoutService.listWrittenMethods(resource.methods);
    const children = this.resourceLayoutService.listChildren(location, locations);
    const typeDeclarations = [
      ...(ownModelsName === null
        ? []
        : this.resourceTypeDeclarationService.buildModelDeclarations(ownModelsName, model)),
      ...this.resourceTypeDeclarationService.buildMethodTypeDeclarations(methods),
    ];
    return {
      path: filePath,
      imports: [
        this.importFrom(filePath, 'src/core/resource.ts', ['APIResource']),
        this.importFrom(filePath, 'src/core/api-promise.ts', ['APIPromise']),
        this.importFrom(filePath, 'src/internal/request-options.ts', ['RequestOptions']),
        ...children.map((child) =>
          this.sourceFileRendererService.buildNamespaceImport(
            this.resourceLayoutService.toModuleSpecifier(filePath, child.filePath),
            `${child.className}API`,
          ),
        ),
        ...this.buildModelImports(
          filePath,
          this.resourceTypeDeclarationService.listUsedModelNames(ownModelsName, methods, model),
          model,
        ),
      ],
      declarations: [
        this.buildClassDeclaration(location, children, methods, model),
        ...typeDeclarations,
        this.buildNamespaceDeclaration(
          location.className,
          typeDeclarations
            .filter(({ kind }) => kind !== TypeScriptDeclarationKind.typeNamespace)
            .map((declaration) => declaration.name),
        ),
      ],
    };
  }

  /**
   * Builds a file for each resource name that declares written models but is no written resource,
   * such as `$shared`: its models alone, at `src/resources/<kebab-name>.ts`.
   *
   * @param locations - every written resource, whose files a models-only file must not replace.
   * @param model - the SDK model.
   * @returns the files, in the order their first model comes.
   * @throws UnwritableSdkModelException when a model uses a model excluded from TypeScript, or a
   *   resource's file has the path.
   */
  buildModelOnlyFiles(
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): ITypeScriptSourceFile[] {
    return this.resourceLayoutService.listModelOnlyResourceNames(model).map((resourceName) => {
      const path = this.claimModelOnlyPath(resourceName, locations);
      return {
        path,
        imports: this.buildModelImports(
          path,
          this.resourceLayoutService
            .listWrittenModels(resourceName, model)
            .flatMap((definition) =>
              this.resourceTypeDeclarationService.listDefinitionModelNames(definition),
            ),
          model,
        ),
        declarations: this.resourceTypeDeclarationService.buildModelDeclarations(
          resourceName,
          model,
        ),
      };
    });
  }

  /**
   * Builds `src/resources/top-level.ts`: the types of the methods that sit on the client.
   *
   * @param model - the SDK model.
   * @returns the file, or `null` when no written client method has a type of its own.
   */
  buildTopLevelFile(model: ISdkModel): ITypeScriptSourceFile | null {
    const methods = this.resourceLayoutService.listWrittenMethods(model.client.methods);
    const declarations = this.resourceTypeDeclarationService.buildMethodTypeDeclarations(methods);
    if (declarations.length === 0) {
      return null;
    }
    return {
      path: topLevelFilePath,
      imports: this.buildModelImports(
        topLevelFilePath,
        this.resourceTypeDeclarationService.listUsedModelNames(null, methods, model),
        model,
      ),
      declarations,
    };
  }

  /**
   * Imports into `src/client.ts` the types its own methods use: theirs from `top-level.ts`, and the
   * models from the files that declare them.
   *
   * @param model - the SDK model.
   * @returns the import statements, type-only.
   */
  buildClientMethodImports(model: ISdkModel): ITypeScriptImport[] {
    const methods = this.resourceLayoutService.listWrittenMethods(model.client.methods);
    const typeNames = this.resourceTypeDeclarationService.listMethodTypeNames(methods);
    return [
      ...(typeNames.length === 0
        ? []
        : [{ ...this.importFrom(clientFilePath, topLevelFilePath, typeNames), isTypeOnly: true }]),
      ...this.buildModelImports(
        clientFilePath,
        this.resourceTypeDeclarationService.listUsedModelNames(null, methods, model),
        model,
      ),
    ];
  }

  /**
   * The path of a models-only file, refusing one a written resource's file already has (a resource
   * named `shared` beside `$shared`'s models), which would otherwise overwrite one with the other.
   */
  private claimModelOnlyPath(
    resourceName: string,
    locations: readonly IResourceLocation[],
  ): string {
    const path = this.resourceLayoutService.toTopLevelFilePath(resourceName);
    const location = locations.find(
      ({ names, filePath, hasSubresources }) =>
        filePath === path ||
        (names.length === 1 &&
          hasSubresources &&
          this.resourceLayoutService.toTopLevelFilePath(names[0] ?? '') === path),
    );
    if (location !== undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `the models of ${resourceName}`,
        `they would be written to ${path}, which is the file of resource ${location.names.join('.')}`,
      );
    }
    return path;
  }

  /** Imports named bindings of one generated file into another. */
  private importFrom(
    fromPath: string,
    toPath: string,
    namedBindings: readonly string[],
  ): ITypeScriptImport {
    return this.sourceFileRendererService.buildNamedImport(
      this.resourceLayoutService.toModuleSpecifier(fromPath, toPath),
      namedBindings,
    );
  }

  /**
   * Imports, by name, every used model another file declares, and refuses a use of a model
   * TypeScript does not write, which would otherwise name a type that does not exist.
   */
  private buildModelImports(
    fromPath: string,
    usedModelNames: readonly string[],
    model: ISdkModel,
  ): ITypeScriptImport[] {
    const importedByFile = new Map<string, Set<string>>();
    for (const modelName of usedModelNames) {
      const definition = model.models.find(({ name }) => name === modelName);
      if (definition?.excludedTargets.includes(typescriptTarget) === true) {
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `model ${modelName}`,
          `it is excluded from typescript (skip, only or an x-stainless skip) but ${fromPath} uses it; writing it inline instead is not supported yet`,
        );
      }
      const modelPath =
        definition === undefined
          ? fromPath
          : this.resourceLayoutService.resolveModelFilePath(definition.resourceName, model);
      if (modelPath !== fromPath) {
        importedByFile.set(modelPath, (importedByFile.get(modelPath) ?? new Set()).add(modelName));
      }
    }
    return [...importedByFile].map(([modelPath, names]) => ({
      ...this.importFrom(fromPath, modelPath, [...names]),
      isTypeOnly: true,
    }));
  }

  /**
   * Declares the resource class: one property per written sub-resource, then one method member per
   * written SDK method.
   */
  private buildClassDeclaration(
    location: IResourceLocation,
    children: readonly IResourceLocation[],
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): ITypeScriptDeclaration {
    const { resource } = location;
    return {
      kind: TypeScriptDeclarationKind.class,
      name: location.className,
      isExported: true,
      docComment: this.resourceMethodService.buildDocComment(
        resource.description,
        resource.deprecation,
      ),
      heritage: 'APIResource',
      members: [
        ...children.map(({ className, propertyPath, resource: child }) => ({
          docComment: this.resourceMethodService.buildDocComment(null, child.deprecation),
          code: `${propertyPath.at(-1) ?? ''}: ${className}API.${className} = new ${className}API.${className}(this._client);`,
        })),
        ...methods.map((method) =>
          this.resourceMethodService.buildMethodMember(
            location.names.join('.'),
            method,
            model.casing,
            'this._client',
          ),
        ),
      ],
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
