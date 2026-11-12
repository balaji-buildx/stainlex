import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import { clientBaseClassPrefix } from './runtime-placeholders.constant.js';

/**
 * The module `createClient` is imported from, as a subpath of the package: the runtime file
 * `src/tree-shakable.ts`, which only an SDK with `enable_treeshaking` ships
 * (`src/tree-shakable.ts:1-102@e335bef`).
 */
export const treeShakableModuleName = 'tree-shakable';

/**
 * Names the base class of a resource: `BaseCharacters`, as the reference SDK names it
 * (`src/resources/characters.ts:13@e335bef`).
 *
 * @param className - the resource's class name.
 * @returns `Base` and the class name.
 */
export const toBaseClassName = (className: string): string =>
  `${clientBaseClassPrefix}${className}`;

/**
 * Writes the `_key` a base resource class carries, the client property path that reaches it
 * (`src/resources/teams/logo.ts:15@e335bef`: `['teams', 'logo']`). `createClient` reads it to put the
 * resource where the full client has it.
 *
 * @param propertyPath - the client properties that reach the resource, top-level first.
 * @returns the static member, with no doc comment.
 */
export function buildResourceKeyMember(propertyPath: readonly string[]): ITypeScriptMember {
  const keys = propertyPath.map((key) => JSON.stringify(key)).join(', ');
  return {
    docComment: null,
    code: `static override readonly _key: readonly [${keys}] = Object.freeze([${keys}] as const);`,
  };
}

/**
 * Splits a resource class in two, as an SDK with tree shaking writes it: `Base<Resource>`, which
 * holds `_key` and the methods, and `<Resource> extends Base<Resource>`, which holds the
 * sub-resource properties. Both carry the resource's doc comment
 * (`src/resources/teams/teams.ts:20-24,143-148@e335bef`).
 *
 * @param declaration - the resource class as it is written without tree shaking: the sub-resource
 *   properties first, then the methods.
 * @param location - the resource.
 * @param subresourceMemberCount - how many of the declaration's first members are sub-resource
 *   properties.
 * @returns the base class declaration, then the resource class declaration.
 */
export function splitResourceClass(
  declaration: ITypeScriptDeclaration,
  location: IResourceLocation,
  subresourceMemberCount: number,
): ITypeScriptDeclaration[] {
  const baseClassName = toBaseClassName(declaration.name);
  return [
    {
      ...declaration,
      kind: TypeScriptDeclarationKind.class,
      name: baseClassName,
      members: [
        buildResourceKeyMember(location.propertyPath),
        ...declaration.members.slice(subresourceMemberCount),
      ],
    },
    {
      ...declaration,
      heritage: baseClassName,
      members: declaration.members.slice(0, subresourceMemberCount),
    },
  ];
}
