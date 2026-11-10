import type { IDeprecationModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';

/** The keywords that open each construct with a body. */
const bodyKeywords: Readonly<Partial<Record<TypeScriptDeclarationKind, string>>> = {
  [TypeScriptDeclarationKind.interface]: 'interface',
  [TypeScriptDeclarationKind.class]: 'class',
  [TypeScriptDeclarationKind.namespace]: 'declare namespace',
  [TypeScriptDeclarationKind.typeNamespace]: 'namespace',
};

/**
 * Renders the TypeScript source model to text: the one place that knows TypeScript's keywords and
 * punctuation, including how an import statement is put together.
 *
 * @remarks
 * The text is correct but not laid out; `PrettierFormatter` decides line breaks and indentation
 * afterwards, so the renderer never needs to know the print width.
 */
export class SourceFileRendererService {
  /**
   * Describes `import { … } from '<specifier>'`.
   *
   * @param moduleSpecifier - the relative, extensionless specifier, for example `../core/resource`.
   * @param namedBindings - the bindings as written, for example `APIResource` or `type Account`.
   * @returns the import, neither type-only nor a re-export; spread it to change either.
   */
  buildNamedImport(moduleSpecifier: string, namedBindings: readonly string[]): ITypeScriptImport {
    return {
      moduleSpecifier,
      namedBindings,
      namespaceBinding: null,
      isTypeOnly: false,
      isReExport: false,
    };
  }

  /**
   * Describes `import * as <name> from '<specifier>'`.
   *
   * @param moduleSpecifier - the relative, extensionless specifier, for example `./core/error`.
   * @param namespaceBinding - the namespace name, for example `Errors`.
   * @returns the import.
   */
  buildNamespaceImport(moduleSpecifier: string, namespaceBinding: string): ITypeScriptImport {
    return { ...this.buildNamedImport(moduleSpecifier, []), namespaceBinding };
  }

  /**
   * Renders one file.
   *
   * @param sourceFile - the file's imports and declarations.
   * @returns the output file, unformatted, without the generated-file header. A file with neither
   *   imports nor declarations is written `export {};`, so it is still a module, as the reference
   *   SDK's empty `resources/top-level.ts` is (AN-M3 7).
   */
  render(sourceFile: ITypeScriptSourceFile): IOutputFile {
    const imports = sourceFile.imports.map((statement) => this.renderImport(statement)).join('\n');
    const declarations = sourceFile.declarations.map((declaration) =>
      this.renderDeclaration(declaration),
    );
    const sections = [imports, ...declarations].filter((section) => section !== '');
    return {
      path: sourceFile.path,
      content: sections.length === 0 ? 'export {};\n' : `${sections.join('\n\n')}\n`,
    };
  }

  /**
   * Renders the braces of a statement with named bindings: a re-export with none is `*`, every
   * binding of the module, as the file of a resource with sub-resources re-exports its index.
   */
  private renderNamedBindings(statement: ITypeScriptImport): string {
    return statement.isReExport && statement.namedBindings.length === 0
      ? '*'
      : `{ ${statement.namedBindings.join(', ')} }`;
  }

  /**
   * Renders an import or re-export statement.
   */
  private renderImport(statement: ITypeScriptImport): string {
    const keyword = statement.isReExport ? 'export' : 'import';
    const typeModifier = statement.isTypeOnly ? ' type' : '';
    const bindings =
      statement.namespaceBinding === null
        ? this.renderNamedBindings(statement)
        : `* as ${statement.namespaceBinding}`;
    return `${keyword}${typeModifier} ${bindings} from '${statement.moduleSpecifier}';`;
  }

  /**
   * Renders a top-level declaration, preceded by its doc comment.
   */
  private renderDeclaration(declaration: ITypeScriptDeclaration): string {
    const exportKeyword = declaration.isExported ? 'export ' : '';
    return `${this.renderDocComment(declaration.docComment)}${exportKeyword}${this.renderConstruct(declaration)}`;
  }

  /**
   * Renders the declaration itself, after any `export` keyword.
   */
  private renderConstruct(declaration: ITypeScriptDeclaration): string {
    const { name } = declaration;
    const heritage = this.renderHeritage(declaration.heritage);
    const bodyKeyword = bodyKeywords[declaration.kind];
    if (bodyKeyword !== undefined) {
      return `${bodyKeyword} ${name}${heritage} ${this.renderBody(declaration.members)}`;
    }
    if (declaration.kind === TypeScriptDeclarationKind.assignment) {
      return `${name} = ${declaration.initializer ?? 'undefined'};`;
    }
    return declaration.kind === TypeScriptDeclarationKind.typeAlias
      ? `type ${name} = ${declaration.initializer ?? 'never'};`
      : `const ${name} = ${declaration.initializer ?? 'undefined'};`;
  }

  /**
   * Renders an `extends` clause, or nothing.
   */
  private renderHeritage(heritage: string | null): string {
    return heritage === null ? '' : ` extends ${heritage}`;
  }

  /**
   * Renders a body in braces, one member per paragraph, as Stainless SDKs space their members.
   */
  private renderBody(members: readonly ITypeScriptMember[]): string {
    const rendered = members.map(
      (member) => `${this.renderDocComment(member.docComment)}${member.code}`,
    );
    return `{\n${rendered.join('\n\n')}\n}`;
  }

  /**
   * Renders a JSDoc block, or nothing when there is no text.
   *
   * @param docComment - the comment's text, possibly several lines, or `null`.
   * @returns the block followed by a newline, or `''`.
   */
  renderDocComment(docComment: string | null): string {
    if (docComment === null) {
      return '';
    }
    const lines = docComment.replace(/\*\//g, '*\\/').split('\n');
    return `/**\n${lines.map((line) => ` * ${line}`.trimEnd()).join('\n')}\n */\n`;
  }

  /**
   * Writes the doc comment text of a model, a property, a method or a resource: its description,
   * then `@deprecated` with the message for TypeScript.
   *
   * @param description - the docstring, or `null`.
   * @param deprecation - the deprecation, or `null`.
   * @returns the comment text, or `null` when there is nothing to say. The message is the
   *   `typescript` entry, else the default; a deprecation with neither does not reach TypeScript
   *   (F6, F7, F8). A union variant and an enum member write no comment, as the reference SDK
   *   writes none. The `@deprecated` form on a model or a method is UNCONFIRMED: only a property's
   *   is observed.
   */
  buildDocComment(
    description: string | null,
    deprecation: IDeprecationModel | null,
  ): string | null {
    const message =
      deprecation?.byTarget.find(({ target }) => target === typescriptTarget)?.message ??
      deprecation?.defaultMessage ??
      null;
    const deprecatedTag = message === null ? null : `@deprecated ${message}`.trimEnd();
    const parts = [description, deprecatedTag].filter((part) => part !== null);
    return parts.length === 0 ? null : parts.join('\n\n');
  }
}
