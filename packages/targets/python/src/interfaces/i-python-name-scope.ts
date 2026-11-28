/**
 * Where a name the Python writer emits lands, and so which names it may not take
 * (`toNameClashRefusal`): a resource's property on the client or on its parent's classes, a method on
 * its resource class, a parameter of a generated method, or a `…Typed` class beside the other classes
 * of a `types/` module (task 480).
 */
export interface IPythonNameScope {
  /**
   * What holds the name, as a refusal names it: `client`, `resource class`, `method` or
   * `types module`.
   */
  owner: string;
  /** The holder's public members, which a name of theirs would replace or be replaced by. */
  memberNames: readonly string[];
  /** The names the holder's module imports, which a name of theirs would bind twice. */
  importedNames: readonly string[];
  /** Whether a name with a leading underscore may be one of the holder's private members. */
  isPrivateNameTaken: boolean;
  /** Whether the name is written as a parameter of a generated method, after its `self`. */
  isParameter: boolean;
  /**
   * The name of the params module the method's body reads its params type from, when the name is a
   * method's parameter; `null` for a name that lands elsewhere or a method with no params module.
   */
  paramsModuleName: string | null;
}
