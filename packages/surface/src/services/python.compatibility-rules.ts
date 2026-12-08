import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import { SurfaceSymbolKind } from '../enums/surface-symbol-kind.enum.js';
import type { ISurfaceChange } from '../interfaces/i-surface-change.js';
import type { ISurfaceSymbol } from '../interfaces/i-surface-symbol.js';
import type { ICompatibilityRules } from '../ports/compatibility-rules.port.js';
import { judgeAddedSymbol } from './compatibility-verdicts.js';
import { judgeOverloads } from './python-signature-judge.js';
import { listSignatureTexts } from './python-signature-text.js';
import { judgeTypeText } from './python-type-text.js';

const callableKinds: readonly SurfaceSymbolKind[] = [
  SurfaceSymbolKind.function,
  SurfaceSymbolKind.method,
];

/**
 * Judges a change of a symbol's type. A callable is judged from its signature text, never from
 * `parameters`: a keyword-only or positional-only change shows only as the `*` and `/` markers there.
 *
 * @param before - the base's symbol.
 * @param after - the head's.
 * @returns the verdict.
 */
function judgeType(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  if (!callableKinds.includes(before.kind)) {
    return judgeTypeText(before.typeText, after.typeText);
  }
  return before.typeText === after.typeText
    ? CompatibilityVerdict.neutral
    : judgeOverloads(
        listSignatureTexts(before.typeText, before.returnTypeText === null),
        listSignatureTexts(after.typeText, after.returnTypeText === null),
      );
}

/**
 * Judges a symbol present on both sides at one path.
 *
 * @param before - the base's symbol.
 * @param after - the head's.
 * @returns `breaking` for another kind or an optional flag that flipped, else the verdict of its type.
 */
function judgeChanged(before: ISurfaceSymbol, after: ISurfaceSymbol): CompatibilityVerdict {
  if (before.kind !== after.kind || before.isOptional !== after.isOptional) {
    return CompatibilityVerdict.breaking;
  }
  return judgeType(before, after);
}

/**
 * The compatibility rules of the Python target (F41, design section 3.1.3). A Python caller passes
 * arguments by position or by keyword, so a keyword parameter's name is surface and a positional-only
 * parameter's is not.
 *
 * @remarks
 * Stainlex-own and UNCONFIRMED against Stainless: the task's rules, and the choices below. Where the
 * model records no direction, each leans toward `breaking` (controller ruling ON-29).
 * - `added` is `additive`, except a required property of an existing type (the diff folds a new
 *   type's members into its one change), which is `breaking`; `ownerMoved` is `neutral`; `removed` and
 *   `renamed` are `breaking`.
 * - `changed` is `breaking` for another kind or an `isOptional` flag that flipped either way (a
 *   `NotRequired` made `Required`, or the reverse), and otherwise by its type: a `Literal` value
 *   removed is `breaking` and one added `additive`; any other added union member is `breaking`.
 * - A callable is judged from its signature text. A renamed keyword, a parameter removed, a new
 *   required parameter, a parameter moved, made keyword-only (`*`) or positional-only (`/`), another
 *   return type, or `async` flipped is `breaking`. A new parameter with a default, `*args` or
 *   `**kwargs`, or a parameter made standard, is `additive`; a renamed positional-only parameter is
 *   `neutral`.
 * - An overloaded callable keeps `returnTypeText` null and its overloads in `typeText`. A removed
 *   overload, or the same ones reordered, is `breaking`; an added one is `additive`.
 *
 * The reader sets `isTypeOnly` and `isProtected` to `false`, so the rules do not read them.
 */
export class PythonCompatibilityRules implements ICompatibilityRules {
  readonly target = 'python';

  /**
   * Judges one change.
   *
   * @param change - a change of two Python surfaces.
   * @returns what the change means for existing callers.
   */
  judge(change: ISurfaceChange): CompatibilityVerdict {
    if (change.kind === SurfaceChangeKind.added) {
      return judgeAddedSymbol(change.head);
    }
    if (change.kind === SurfaceChangeKind.ownerMoved) {
      return CompatibilityVerdict.neutral;
    }
    if (change.kind === SurfaceChangeKind.changed && change.base !== null && change.head !== null) {
      return judgeChanged(change.base, change.head);
    }
    return CompatibilityVerdict.breaking;
  }
}
