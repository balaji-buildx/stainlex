import {
  type IMethodModel,
  type ISdkModel,
  ParameterLocation,
  RequestEncoding,
} from '@stainlex/sdk-model';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import { resolveAcceptMediaType } from '../constants/accept-media-type.constant.js';
import { resolveContentTypeMediaType } from '../constants/content-type-media-type.constant.js';
import { paginationFilePath, topLevelFilePath } from '../constants/resource-file-paths.constant.js';
import { isFileSent } from '../constants/upload-writing.constant.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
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
 * response types, then their params types, then its websocket method's event and query types (F14),
 * then a `declare namespace` re-exporting those types under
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
   */
  buildResourceFile(
    location: IResourceLocation,
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): ITypeScriptSourceFile {
    const { filePath, resource } = location;
    const methods = this.resourceLayoutService.listWrittenMethods(resource.methods);
    const children = this.resourceLayoutService.listChildren(location, locations);
    const typeDeclarations = [
      ...this.resourceTypeDeclarationService.buildModelDeclarations(location.names, model),
      ...this.resourceTypeDeclarationService.buildMethodTypeDeclarations(methods, model),
      ...this.resourceTypeDeclarationService.buildWebSocketTypeDeclarations(location, model),
    ];
    return {
      path: filePath,
      imports: [
        this.importFrom(filePath, 'src/core/resource.ts', ['APIResource']),
        this.importFrom(filePath, 'src/core/api-promise.ts', ['APIPromise']),
        ...this.buildHeaderImports(filePath, methods),
        this.importFrom(filePath, 'src/internal/request-options.ts', ['RequestOptions']),
        ...this.buildUploadImports(filePath, methods),
        ...this.buildPageImports(filePath, methods, model),
        ...children.map((child) =>
          this.sourceFileRendererService.buildNamespaceImport(
            this.resourceLayoutService.toModuleSpecifier(filePath, child.filePath),
            `${child.className}API`,
          ),
        ),
        ...this.buildModelImports(
          filePath,
          [
            ...this.resourceTypeDeclarationService.listUsedModelNames(
              location.names,
              methods,
              model,
            ),
            ...this.resourceTypeDeclarationService.listWebSocketModelNames(location, model),
          ],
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
   * Builds a file for each resource that declares written models but is no written resource,
   * such as `$shared`: its models alone, at `src/resources/<kebab-name>.ts`.
   *
   * @param model - the SDK model.
   * @returns the files, in the order their first model comes. One whose path a written resource's
   *   file already has is listed by `ResourceLayoutService.listLayoutShapes` first.
   */
  buildModelOnlyFiles(model: ISdkModel): ITypeScriptSourceFile[] {
    return this.resourceLayoutService.listModelOnlyResourcePaths(model).map((resourcePath) => {
      const path = this.resourceLayoutService.toModelOnlyFilePath(resourcePath);
      return {
        path,
        imports: this.buildModelImports(
          path,
          this.resourceLayoutService
            .listWrittenModels(resourcePath, model)
            .flatMap((definition) =>
              this.resourceTypeDeclarationService.listDefinitionModelNames(definition, model),
            ),
          model,
        ),
        declarations: this.resourceTypeDeclarationService.buildModelDeclarations(
          resourcePath,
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
    const declarations = this.resourceTypeDeclarationService.buildMethodTypeDeclarations(
      methods,
      model,
    );
    if (declarations.length === 0) {
      return null;
    }
    return {
      path: topLevelFilePath,
      imports: [
        ...(isFileSent(methods) ? [this.importUploadable(topLevelFilePath)] : []),
        ...this.buildPageClassImports(topLevelFilePath, methods, model),
        ...this.buildModelImports(
          topLevelFilePath,
          this.resourceTypeDeclarationService.listUsedModelNames(null, methods, model),
          model,
        ),
      ],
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
    const typeNames = this.resourceTypeDeclarationService.listMethodTypeNames(methods, model);
    return [
      ...this.buildHeaderImports(clientFilePath, methods),
      ...this.buildUploadImports(clientFilePath, methods),
      ...this.buildPageImports(clientFilePath, methods, model),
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
   * Imports, as types, the page classes the page aliases of a file name (F13): `top-level.ts` has
   * no class that calls them, so it needs only the types. None when no method has an alias.
   */
  private buildPageClassImports(
    fromPath: string,
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): ITypeScriptImport[] {
    const pageClassNames = this.resourceMethodService.listPageClassNames(
      methods.filter(({ pagination }) => pagination?.hasPageAlias === true),
      model,
    );
    return pageClassNames.length === 0
      ? []
      : [{ ...this.importFrom(fromPath, paginationFilePath, pageClassNames), isTypeOnly: true }];
  }

  /**
   * Imports what paginated methods return (F13): `PagePromise` from the runtime, and their page
   * classes from `src/pagination.ts`. None when no method of the file is paginated.
   */
  private buildPageImports(
    fromPath: string,
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): ITypeScriptImport[] {
    const pageClassNames = this.resourceMethodService.listPageClassNames(methods, model);
    return pageClassNames.length === 0
      ? []
      : [
          this.importFrom(fromPath, 'src/core/pagination.ts', ['PagePromise']),
          this.importFrom(fromPath, paginationFilePath, pageClassNames),
        ];
  }

  /**
   * Imports `buildHeaders` from the runtime when a method of the file sends a header: an `Accept` of
   * its own (`resolveAcceptMediaType`: erratum 40-R2, T12), a `Content-Type` of its own
   * (`resolveContentTypeMediaType`) or a header parameter (F19), which it
   * merges under the caller's headers; none otherwise.
   */
  private buildHeaderImports(
    fromPath: string,
    methods: readonly IMethodModel[],
  ): ITypeScriptImport[] {
    return methods.some(
      (method) =>
        resolveAcceptMediaType(method) !== null ||
        resolveContentTypeMediaType(method) !== null ||
        method.parameters.some(({ location }) => location === ParameterLocation.header),
    )
      ? [this.importFrom(fromPath, 'src/internal/headers.ts', ['buildHeaders'])]
      : [];
  }

  /**
   * Imports what the file's methods need to send a non-JSON body (F15): `Uploadable` when a
   * parameter holds a file, `multipartFormRequestOptions` for a multipart body, and `stringifyQuery`
   * with the SDK's `queryFormat` for a form-urlencoded body; none otherwise.
   */
  private buildUploadImports(
    fromPath: string,
    methods: readonly IMethodModel[],
  ): ITypeScriptImport[] {
    const isEncodedAs = (encoding: RequestEncoding): boolean =>
      methods.some(({ requestEncoding }) => requestEncoding === encoding);
    return [
      ...(isFileSent(methods) ? [this.importUploadable(fromPath)] : []),
      ...(isEncodedAs(RequestEncoding.multipart)
        ? [this.importFrom(fromPath, 'src/internal/uploads.ts', ['multipartFormRequestOptions'])]
        : []),
      ...(isEncodedAs(RequestEncoding.formUrlEncoded)
        ? [
            this.importFrom(fromPath, 'src/internal/utils/query.ts', [
              'queryFormat',
              'stringifyQuery',
            ]),
          ]
        : []),
    ];
  }

  /** Imports the runtime's `Uploadable` type, which a file parameter is written as (F15). */
  private importUploadable(fromPath: string): ITypeScriptImport {
    return this.importFrom(fromPath, 'src/core/uploads.ts', ['type Uploadable']);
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
   * Imports, by name, every used model another file declares. A use of a model TypeScript does not
   * write is listed by the unwritable-shape finder first.
   */
  private buildModelImports(
    fromPath: string,
    usedModelNames: readonly string[],
    model: ISdkModel,
  ): ITypeScriptImport[] {
    const importedByFile = new Map<string, Set<string>>();
    for (const modelName of usedModelNames) {
      const definition = model.models.find(({ name }) => name === modelName);
      const modelPath =
        definition === undefined
          ? fromPath
          : this.resourceLayoutService.resolveModelFilePath(definition.resourcePath, model);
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
      docComment: this.sourceFileRendererService.buildDocComment(
        resource.description,
        resource.deprecation,
      ),
      heritage: 'APIResource',
      members: [
        ...children.map(({ className, propertyPath, resource: child }) => ({
          docComment: this.sourceFileRendererService.buildDocComment(null, child.deprecation),
          code: `${propertyPath.at(-1) ?? ''}: ${className}API.${className} = new ${className}API.${className}(this._client);`,
        })),
        ...methods.map((method) =>
          this.resourceMethodService.buildMethodMember(
            location.names.join('.'),
            method,
            model,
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
