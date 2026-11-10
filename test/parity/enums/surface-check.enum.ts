/**
 * What a surface case checks about the generated SDK's exported type names (parity gate plan §5, M1).
 */
export enum SurfaceCheck {
  /**
   * Every `api.md` type name under the case's headings that the spec has as a component is exported,
   * with that exact spelling, as a type or interface.
   */
  apiMdTypeNames = 'apiMdTypeNames',
  /**
   * Every such name with a run of capitals (`Base64PDFSource`) is exported exactly, and no spelling
   * that differs from it only in case (`Base64PdfSource`) is exported.
   */
  acronymCasing = 'acronymCasing',
  /**
   * Output parity check 2, its classed list: the public surfaces of both SDKs are diffed, every
   * difference is classed by the reference's rationale table, and the classed list equals the
   * committed one. A regression guard, due as soon as the list is committed.
   */
  publicSurfaceDiff = 'publicSurfaceDiff',
  /**
   * Output parity check 2, its parity condition (M3): no *fix* row remains and the structural
   * checklist of F21 acceptance 3 holds. Before its milestone it may fail only with
   * `SurfaceFixRowsRemainException`.
   */
  publicSurfaceParity = 'publicSurfaceParity',
}
