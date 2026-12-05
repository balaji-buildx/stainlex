import type { ISdkModel } from '@stainlex/sdk-model';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IClientNamespaceSource } from '../interfaces/i-client-namespace-source.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The client file, whose declarations this service renders. */
const clientFilePath = 'src/client.ts';

/** The prefix a type-only binding of a re-export statement carries, as `type Account`. */
const typeBindingPrefix = 'type ';

/**
 * Writes what `src/client.ts` declares after the client class (M2c task 118; AN-M2c 11): one
 * `<Client>.<Resource> = API.<Resource>;` per top-level resource, then the namespace merged with the
 * class, so `Acme.Accounts` is the `Accounts` class and `Acme.Account` the `Account` type.
 *
 * @remarks
 * - Every name is read from the written `src/resources/index.ts` and `src/pagination.ts`, so the
 *   namespace names exactly what they export, in their order, and nothing else.
 * - A class is an `export import` alias, which carries its value, its instance type and its own
 *   namespace. Everything type-only is an `export type` alias (ruling OD-56), so the namespace also
 *   compiles under `isolatedModules`, where `export import` cannot reach a type exported with
 *   `export type` (TS1379).
 * - The aliases go through the `API` and `Pagination` namespace imports, the form AN uses for its
 *   shared types (`client.ts:1309-1320`) and page classes (`:1089`), rather than AN's `export { … }`
 *   of names `client.ts` imports one by one: so no resource or model name can clash with a binding of
 *   the client file. A model named like a namespace member is refused by
 *   `ClientMemberShapeService.listNamespaceShapes`.
 */
export class ClientNamespaceService {
  /**
   * @param sourceFileRendererService - renders the namespace declaration.
   * @param typeScriptNamingService - cases a top-level resource's name as its class name.
   */
  constructor(
    private readonly sourceFileRendererService: SourceFileRendererService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
  ) {}

  /**
   * Renders the resource assignments and the namespace.
   *
   * @param model - the SDK model, whose client class names the statics and the namespace.
   * @param source - the written resource index and pages files.
   * @returns the code, unformatted, with no trailing newline.
   */
  renderClientNamespace(model: ISdkModel, source: IClientNamespaceSource): string {
    const { className } = model.client;
    const mergedNames = this.listMergedClassNames(model);
    const assignments = source.resourceIndexFile.imports
      .flatMap(({ namedBindings }) =>
        namedBindings.filter(
          (name) => !name.startsWith(typeBindingPrefix) && !mergedNames.includes(name),
        ),
      )
      .map((name) => `${className}.${name} = API.${name};`);
    const namespace = this.sourceFileRendererService
      .render({
        path: clientFilePath,
        imports: [],
        declarations: [this.buildNamespaceDeclaration(className, source)],
      })
      .content.trimEnd();
    return [...(assignments.length === 0 ? [] : [assignments.join('\n')]), namespace].join('\n\n');
  }

  /**
   * Declares the namespace (AN `client.ts:1084-1321`): `RequestOptions`, each page class with the
   * params and response types `src/pagination.ts` declares for it, then every binding
   * `src/resources/index.ts` re-exports, one member per statement and in its order.
   *
   * @remarks
   * The index also re-exports the `$client` methods' types, so they are listed too, a placement AN
   * has no example of (UNCONFIRMED; AN-M2c 11).
   */
  private buildNamespaceDeclaration(
    className: string,
    { resourceIndexFile, pagesFile }: IClientNamespaceSource,
  ): ITypeScriptDeclaration {
    const resourceMembers = resourceIndexFile.imports.map(({ namedBindings }) =>
      this.toMember(
        namedBindings.map((binding) =>
          binding.startsWith(typeBindingPrefix)
            ? `export ${binding} = API.${binding.slice(typeBindingPrefix.length)};`
            : `export import ${binding} = API.${binding};`,
        ),
      ),
    );
    return {
      kind: TypeScriptDeclarationKind.namespace,
      name: className,
      isExported: true,
      docComment: null,
      heritage: null,
      members: [
        this.toMember(['export type RequestOptions = Opts.RequestOptions;']),
        ...this.listPageMembers(pagesFile),
        ...resourceMembers,
      ],
      initializer: null,
    };
  }

  /**
   * Names the top-level resource classes a model of the same name merges with: a model declared in a
   * top-level resource and named like that resource's own class (the shared model keeps that name,
   * H-M7 7). The class is not
   * assigned to the client, as H writes `Resources` (no `Hypeman.Resources = Resources;`); the namespace
   * still names the merged symbol, class, interface and namespace together, as H's
   * `type Resources as Resources` does (`src/client.ts:909`).
   *
   * @param model - the SDK model.
   * @returns the merged names.
   */
  private listMergedClassNames(model: ISdkModel): string[] {
    return model.models
      .filter(
        ({ name, resourcePath: [resourceName, ...nested] }) =>
          resourceName !== undefined &&
          nested.length === 0 &&
          this.typeScriptNamingService.toPascalCase(resourceName, model.casing) === name,
      )
      .map(({ name }) => name);
  }

  /**
   * Writes, for each page class `src/pagination.ts` declares, the class and then its `…Params` and
   * `…Response` types, in AN's order (`client.ts:1089-1090`), naming only those the file exports. A
   * generic type keeps its parameters on both sides (`CursorPageResponse<Item>`); the pages file
   * declares them without constraints.
   */
  private listPageMembers(pagesFile: ITypeScriptSourceFile | null): ITypeScriptMember[] {
    const exported = (pagesFile?.declarations ?? []).filter(({ isExported }) => isExported);
    const toBareName = (name: string): string => name.replace(/<.*$/s, '');
    const typeNames = new Map(
      exported
        .filter(({ kind }) => kind !== TypeScriptDeclarationKind.class)
        .map(({ name }) => [toBareName(name), name]),
    );
    return exported
      .filter(({ kind }) => kind === TypeScriptDeclarationKind.class)
      .map(({ name }) => {
        const pageName = toBareName(name);
        const typeLines = [`${pageName}Params`, `${pageName}Response`].flatMap((bareName) => {
          const declaredName = typeNames.get(bareName);
          return declaredName === undefined
            ? []
            : [`export type ${declaredName} = Pagination.${declaredName};`];
        });
        return this.toMember([`export import ${pageName} = Pagination.${pageName};`, ...typeLines]);
      });
  }

  /** Writes one namespace member of several lines, with no doc comment. */
  private toMember(lines: readonly string[]): ITypeScriptMember {
    return { docComment: null, code: lines.join('\n') };
  }
}
