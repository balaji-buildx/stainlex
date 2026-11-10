/**
 * What one row of the public-surface diff (output parity check 2) says differs between the reference
 * SDK and the generated SDK.
 *
 * @remarks
 * A name present on one side only is one row; nothing below it is compared, so a missing class is
 * one row rather than one per member.
 */
export enum SurfaceDifferenceAspect {
  /** A `src/` module file exists on one side only. */
  file = 'file',
  /** A public export path exists on one side only. */
  export = 'export',
  /** An export path gives a value on one side and a type only on the other. */
  typeOnly = 'typeOnly',
  /** The declaration's kinds differ (class, interface, type alias, namespace, ...). */
  kinds = 'kinds',
  /** The names a class or interface extends differ. */
  bases = 'bases',
  /** A type alias's or variable's type differs. */
  type = 'type',
  /** A function's call signatures differ. */
  signatures = 'signatures',
  /** A member exists on one side only. */
  member = 'member',
  /** A member's kind, or its static, protected or readonly flag, differs. */
  memberKind = 'memberKind',
  /** A member's optionality differs. */
  memberOptional = 'memberOptional',
  /** A member admits `null` or `undefined` on one side only. */
  memberNullable = 'memberNullable',
  /** A property's normalised type text differs. */
  memberType = 'memberType',
  /** A method's or constructor's signatures differ. */
  memberSignatures = 'memberSignatures',
  /** A resource method exists on one side only. */
  resourceMethod = 'resourceMethod',
  /** A resource method's signatures differ. */
  resourceSignatures = 'resourceSignatures',
}
