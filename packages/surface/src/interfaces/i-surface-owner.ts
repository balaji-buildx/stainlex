/**
 * The declaration a member symbol belongs to, and the path its members are listed under (design
 * §3.1.1).
 */
export interface ISurfaceOwner {
  /**
   * The declaration's identity: equal for every path that reaches one declaration, and equal across
   * two SDKs that declare it the same way (a TypeScript declaration's module and declared name).
   */
  declaration: string;
  /**
   * The path the declaration's members are listed under. It can differ between two SDKs while the
   * declaration does not, when a re-export at another path takes over the listing.
   */
  path: string;
}
