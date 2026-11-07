import {
  type IMethodModel,
  type ISdkModel,
  ParameterLocation,
  RequestEncoding,
} from '@stainlex/sdk-model';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceFileParts } from '../interfaces/i-resource-file-parts.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import { resolveAcceptMediaType } from '../constants/accept-media-type.constant.js';
import { resolveContentTypeMediaType } from '../constants/content-type-media-type.constant.js';
import { paginationFilePath, topLevelFilePath } from '../constants/resource-file-paths.constant.js';
import { isStreamReturned } from '../constants/streaming-method.constant.js';
import { isFileArgumentSent, isFileSent } from '../constants/upload-writing.constant.js';

/** The client file, which imports the types of the methods that sit on the client. */
const clientFilePath = 'src/client.ts';

/**
 * Builds each written resource's file, the models-only files and `src/resources/top-level.ts`, in
 * the layout of a Stainless SDK (`ResourceLayoutService` places them).
 *
 * @remarks
 * A resource file holds the resource class, then the models the resource declares, then its methods'
 * response types, then their params types, then its websocket method's event and query types (F14) and its
 * webhook-unwrap methods' event unions (F17),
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
   * @param parts - the layout, the type declarations (HTTP and websocket or webhook), the method
   *   writers and the renderer.
   */
  constructor(private readonly parts: IResourceFileParts) {}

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
    const methods = this.parts.resourceLayoutService.listWrittenMethods(resource.methods);
    const children = this.parts.resourceLayoutService.listChildren(location, locations);
    const typeDeclarations = [
      ...this.parts.resourceTypeDeclarationService.buildModelDeclarations(location.names, model),
      ...this.parts.resourceTypeDeclarationService.buildMethodTypeDeclarations(methods, model),
      ...this.parts.methodOwnedTypeService.buildMethodOwnedTypeDeclarations(location, model),
    ];
    return {
      path: filePath,
      imports: [
        ...this.parts.webhookMethodService.buildImports(location, model),
        this.importFrom(filePath, 'src/core/resource.ts', ['APIResource']),
        this.importFrom(filePath, 'src/core/api-promise.ts', ['APIPromise']),
        ...this.buildHeaderImports(filePath, methods),
        this.importFrom(filePath, 'src/internal/request-options.ts', ['RequestOptions']),
        ...this.buildUploadImports(filePath, methods, isFileSent(methods)),
        ...this.buildStreamImports(filePath, methods),
        ...this.buildPageImports(filePath, methods, model),
        ...children.map((child) =>
          this.parts.sourceFileRendererService.buildNamespaceImport(
            this.parts.resourceLayoutService.toModuleSpecifier(filePath, child.filePath),
            `${child.className}API`,
          ),
        ),
        ...this.buildModelImports(
          filePath,
          [
            ...this.parts.resourceTypeDeclarationService.listUsedModelNames(
              location.names,
              methods,
              model,
            ),
            ...this.parts.methodOwnedTypeService.listMethodOwnedModelNames(location, model),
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
    return this.parts.resourceLayoutService
      .listModelOnlyResourcePaths(model)
      .map((resourcePath) => {
        const path = this.parts.resourceLayoutService.toModelOnlyFilePath(resourcePath);
        return {
          path,
          imports: this.buildModelImports(
            path,
            this.parts.resourceLayoutService
              .listWrittenModels(resourcePath, model)
              .flatMap((definition) =>
                this.parts.resourceTypeDeclarationService.listDefinitionModelNames(
                  definition,
                  model,
                ),
              ),
            model,
          ),
          declarations: this.parts.resourceTypeDeclarationService.buildModelDeclarations(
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
    const methods = this.parts.resourceLayoutService.listWrittenMethods(model.client.methods);
    const declarations = this.parts.resourceTypeDeclarationService.buildMethodTypeDeclarations(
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
          this.parts.resourceTypeDeclarationService.listUsedModelNames(null, methods, model),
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
    const methods = this.parts.resourceLayoutService.listWrittenMethods(model.client.methods);
    const typeNames = this.parts.resourceTypeDeclarationService.listMethodTypeNames(methods, model);
    return [
      ...this.buildHeaderImports(clientFilePath, methods),
      ...this.buildUploadImports(clientFilePath, methods, isFileArgumentSent(methods)),
      ...this.buildStreamImports(clientFilePath, methods),
      ...this.buildPageImports(clientFilePath, methods, model),
      ...(typeNames.length === 0
        ? []
        : [{ ...this.importFrom(clientFilePath, topLevelFilePath, typeNames), isTypeOnly: true }]),
      ...this.buildModelImports(
        clientFilePath,
        this.parts.resourceTypeDeclarationService.listUsedModelNames(null, methods, model),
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
    const pageClassNames = this.parts.resourceMethodService.listPageClassNames(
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
    const pageClassNames = this.parts.resourceMethodService.listPageClassNames(methods, model);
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
   * Imports what the file's methods need to send a non-JSON body (F15): `Uploadable` when the file
   * names it, `multipartFormRequestOptions` for a multipart body, and `stringifyQuery` with the SDK's
   * `queryFormat` for a form-urlencoded body; none otherwise.
   *
   * @param fromPath - the importing file.
   * @param methods - the file's written methods.
   * @param isUploadableNamed - whether the file writes a file type: any file parameter for a resource
   *   file, which declares its params types too (`isFileSent`); only a positional one for
   *   `src/client.ts`, whose params types live in `top-level.ts` (`isFileArgumentSent`).
   * @returns the import statements.
   */
  private buildUploadImports(
    fromPath: string,
    methods: readonly IMethodModel[],
    isUploadableNamed: boolean,
  ): ITypeScriptImport[] {
    const isEncodedAs = (encoding: RequestEncoding): boolean =>
      methods.some(({ requestEncoding }) => requestEncoding === encoding);
    return [
      ...(isUploadableNamed ? [this.importUploadable(fromPath)] : []),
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

  /**
   * Imports what the file's streaming methods return (F14): `Stream`, and `JSONLDecoder` for a JSON
   * Lines response with no block (MB-1); none otherwise.
   */
  private buildStreamImports(
    fromPath: string,
    methods: readonly IMethodModel[],
  ): ITypeScriptImport[] {
    return [
      ...(isStreamReturned(methods, false)
        ? [this.importFrom(fromPath, 'src/core/streaming.ts', ['Stream'])]
        : []),
      ...(isStreamReturned(methods, true)
        ? [this.importFrom(fromPath, 'src/internal/decoders/jsonl.ts', ['JSONLDecoder'])]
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
    return this.parts.sourceFileRendererService.buildNamedImport(
      this.parts.resourceLayoutService.toModuleSpecifier(fromPath, toPath),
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
          : this.parts.resourceLayoutService.resolveModelFilePath(definition.resourcePath, model);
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
   * written SDK method, then one per written webhook-unwrap method.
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
      docComment: this.parts.sourceFileRendererService.buildDocComment(
        resource.description,
        resource.deprecation,
      ),
      heritage: 'APIResource',
      members: [
        ...children.map(({ className, propertyPath, resource: child }) => ({
          docComment: this.parts.sourceFileRendererService.buildDocComment(null, child.deprecation),
          code: `${propertyPath.at(-1) ?? ''}: ${className}API.${className} = new ${className}API.${className}(this._client);`,
        })),
        ...methods.map((method) =>
          this.parts.resourceMethodService.buildMethodMember(
            location.names.join('.'),
            method,
            model,
            'this._client',
          ),
        ),
        ...this.parts.webhookMethodService.buildMethodMembers(location, model),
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
