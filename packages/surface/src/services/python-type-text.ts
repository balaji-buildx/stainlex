import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import { splitTopLevel } from './python-signature-text.js';

const literalPattern = /^Literal\[([\s\S]*)\]$/;
const literalPrefix = 'Literal[';

/**
 * Lists the alternatives of a type's text: the members of its top-level union, with every `Literal`
 * written as one alternative per value, so `Literal["a", "b"]` and `Literal["a"] | Literal["b"]` list
 * the same.
 *
 * @param typeText - the type text.
 * @returns the alternatives, each once.
 */
function listAlternatives(typeText: string): Set<string> {
  const alternatives = new Set<string>();
  for (const part of splitTopLevel(typeText, ' | ')) {
    const values = literalPattern.exec(part)?.[1];
    if (values === undefined) {
      alternatives.add(part);
    } else {
      splitTopLevel(values, ', ').forEach((value) => alternatives.add(`${literalPrefix}${value}]`));
    }
  }
  return alternatives;
}

/**
 * Judges a change of a Python type text. A removed alternative breaks a caller that used it and an
 * added `Literal` value is `additive` (the task's rule); any other added alternative is `breaking`
 * (ON-29: the model records no direction, so a widened type leans toward breaking).
 *
 * @param before - the base's type text.
 * @param after - the head's.
 * @returns `neutral` for the same alternatives, `additive` when only `Literal` values were added,
 *   else `breaking`.
 */
export function judgeTypeText(before: string, after: string): CompatibilityVerdict {
  if (before === after) {
    return CompatibilityVerdict.neutral;
  }
  const beforeAlternatives = listAlternatives(before);
  const afterAlternatives = listAlternatives(after);
  if ([...beforeAlternatives].some((alternative) => !afterAlternatives.has(alternative))) {
    return CompatibilityVerdict.breaking;
  }
  const added = [...afterAlternatives].filter(
    (alternative) => !beforeAlternatives.has(alternative),
  );
  if (added.length === 0) {
    return CompatibilityVerdict.neutral;
  }
  return added.every((alternative) => alternative.startsWith(literalPrefix))
    ? CompatibilityVerdict.additive
    : CompatibilityVerdict.breaking;
}
