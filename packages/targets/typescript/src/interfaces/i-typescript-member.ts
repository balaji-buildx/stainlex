/**
 * One member of an interface, class or namespace body: a property, a method or an export clause.
 *
 * @remarks
 * The member's code is a fragment of TypeScript, not a structure, because Prettier owns its layout and
 * nothing reads it after it is built. Its doc comment is kept apart so every member's JSDoc is
 * rendered by one routine.
 */
export interface ITypeScriptMember {
  /** The JSDoc text, without comment markers, or `null` for none. */
  docComment: string | null;
  /** The member's code, for example `name: string;` or a whole method. */
  code: string;
}
