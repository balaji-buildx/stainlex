import { HonouredExtensionScope } from '../enums/honoured-extension-scope.enum.js';
import type { IHonouredExtension } from '../interfaces/i-honoured-extension.js';

/**
 * The catalogued extensions whose effect stainlex honours today, and where.
 *
 * @remarks
 * Each honouring task adds its extensions as it makes them take effect. A catalogued extension at a
 * valid placement that is missing here, or outside its scope, is `Config/NotYetHonoured` (P1), so
 * none is silently ignored.
 * - Task 15 (F7) reads the union variant name, the enum member extensions, `x-stainless-const` and
 *   `x-stainless-any` into the SDK model.
 * - Task 16 (F7) reads `x-stainless-model` on a component schema; `x-stainless-skip`,
 *   `x-stainless-model-skip`, `x-stainless-model-only` and `x-stainless-deprecation-message` on a
 *   declared model's schema (the last on an operation stays F6's); and `x-stainless-param` as a
 *   params type name on a request body's schema (its `false` form, and its parameter placement,
 *   are not honoured yet).
 * - Task 19 (F6) reads `x-stainless-soft-required` on a parameter, its only placement.
 */
export const honouredExtensions: readonly IHonouredExtension[] = [
  { name: 'x-stainless-any', scope: HonouredExtensionScope.anywhere },
  { name: 'x-stainless-variantName', scope: HonouredExtensionScope.anywhere },
  { name: 'x-stainless-renameMap', scope: HonouredExtensionScope.anywhere },
  { name: 'x-stainless-const', scope: HonouredExtensionScope.anywhere },
  { name: 'x-stainless-enum-deprecations', scope: HonouredExtensionScope.anywhere },
  { name: 'x-enum-descriptions', scope: HonouredExtensionScope.anywhere },
  { name: 'x-stainless-model', scope: HonouredExtensionScope.componentSchema },
  { name: 'x-stainless-skip', scope: HonouredExtensionScope.declaredModelSchema },
  { name: 'x-stainless-model-skip', scope: HonouredExtensionScope.declaredModelSchema },
  { name: 'x-stainless-model-only', scope: HonouredExtensionScope.declaredModelSchema },
  { name: 'x-stainless-deprecation-message', scope: HonouredExtensionScope.declaredModelSchema },
  { name: 'x-stainless-param', scope: HonouredExtensionScope.paramsTypeName },
  { name: 'x-stainless-soft-required', scope: HonouredExtensionScope.anywhere },
];
