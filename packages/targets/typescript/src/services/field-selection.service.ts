import type { IObjectConstraintsModel } from '@stainlex/sdk-model';

import type { ITestField } from '../interfaces/i-test-field.js';
import type { ITestFieldSelection } from '../interfaces/i-test-field-selection.js';

/**
 * Decides which fields of an object a generated test fills (F35): the rules about an object's
 * entries as a whole, kept apart from the values each field takes.
 *
 * @remarks
 * Stateless, and a fixed function of the fields and the rules it is given, in the order given (P3).
 * Every rule here is stainlex's own, UNCONFIRMED against Stainless (D41): no source states how
 * Stainless picks the fields of a generated test's value. In order:
 * 1. The required fields and the forced ones (a discriminator, or a key another part of the value
 *    already sets) are filled; every other one too when the test fills optional fields, except a
 *    `readOnly` one, which a request does not send (T3).
 * 2. A required name no field declares has no value that type-checks: refused (T2).
 * 3. Of each set of alternative required names, the first whose fields all exist and are not
 *    `readOnly` is filled; for a `oneOf`, one that would complete another is skipped, and every other
 *    set becomes a forbidden set (T5).
 * 4. Of each forbidden set (`not: {required}`) that the fields complete, the last optional member,
 *    in field order, is left out; a set of required fields alone is refused (T6).
 * 5. Below `minProperties`, unfilled fields are added in field order, skipping one that would
 *    complete a forbidden set; above `maxProperties`, optional fields are left out from the last.
 *    Too few fields, or more required ones than the maximum, are refused (T4). Only the fields
 *    given are counted, not the entries of the models an object composes.
 *
 * The refusals of rules 2 and 5 are omittable (ruling D2-c): the value has no valid derivation, so
 * it is left out with its nearest optional holder, or the test is skipped (T11, D4).
 */
export class FieldSelectionService {
  /**
   * Selects the fields a test fills.
   *
   * @param fields - the object's fields, in spec order.
   * @param constraints - what the object says of its fields as a whole, or `null`.
   * @param includesOptional - whether the test fills optional fields.
   * @param forcedNames - the wire names filled whatever their presence: a discriminator, or a key
   *   another part of the value already sets.
   * @returns the fields to fill, in the order given, and why no selection satisfies the rules, if
   *   none does; the fields of the first rule are returned with a refusal. In the test with optional
   *   fields, a field the keywords need (one the test with only required fields fills: a chosen
   *   alternative, or one that reaches `minProperties`) is returned with `isRequired` set, so a
   *   value it holds with no valid derivation blocks the object instead of being left out of it
   *   (D4 review M2).
   */
  selectFields<TField extends ITestField>(
    fields: readonly TField[],
    constraints: IObjectConstraintsModel | null,
    includesOptional: boolean,
    forcedNames: readonly string[],
  ): ITestFieldSelection<TField> {
    const base = fields.filter(
      (field) =>
        field.isRequired ||
        forcedNames.includes(field.wireName) ||
        (includesOptional && !field.isReadOnly),
    );
    if (constraints === null) {
      return { fields: base, refusal: null, isOmittable: false };
    }
    const selection = this.applyConstraints(fields, base, constraints, forcedNames);
    if (selection.refusal !== null) {
      return { ...selection, fields: base };
    }
    return includesOptional
      ? {
          ...selection,
          fields: this.markNeeded(selection.fields, fields, constraints, forcedNames),
        }
      : selection;
  }

  /**
   * Sets `isRequired` on each selected field the test with only required fields also fills, which
   * the object's keywords need whatever the test.
   */
  private markNeeded<TField extends ITestField>(
    selected: readonly TField[],
    fields: readonly TField[],
    constraints: IObjectConstraintsModel,
    forcedNames: readonly string[],
  ): TField[] {
    const needed = this.selectFields(fields, constraints, false, forcedNames).fields;
    return selected.map((field) =>
      needed.includes(field) && !field.isRequired ? { ...field, isRequired: true } : field,
    );
  }

  /**
   * Applies an object's keywords to the base selection: refuses an undeclared required name, fills
   * the chosen alternatives, leaves out what completes a forbidden set, and fits the count.
   */
  private applyConstraints<TField extends ITestField>(
    fields: readonly TField[],
    base: readonly TField[],
    constraints: IObjectConstraintsModel,
    forcedNames: readonly string[],
  ): ITestFieldSelection<TField> {
    if (constraints.undeclaredRequired.length > 0) {
      const names = constraints.undeclaredRequired.join(', ');
      return {
        fields: [],
        refusal: `an object whose required ${names} no property declares`,
        isOmittable: true,
      };
    }
    const chosen = this.chooseAlternatives(fields, constraints);
    if (chosen.refusal !== null) {
      return chosen;
    }
    const keptNames = [...chosen.fields.map(({ wireName }) => wireName), ...forcedNames];
    const kept = fields.filter((field) => field.isRequired || keptNames.includes(field.wireName));
    const forbiddenSets = [
      ...constraints.forbiddenSets,
      ...this.listExcludedAlternatives(constraints, keptNames),
    ];
    const selected = fields.filter((field) => kept.includes(field) || base.includes(field));
    const allowed = this.leaveOutForbidden(selected, kept, forbiddenSets);
    if (allowed.refusal !== null) {
      return allowed;
    }
    const filled = this.fillToMinimum(
      fields,
      allowed.fields,
      constraints.minProperties,
      forbiddenSets,
    );
    return filled.refusal === null
      ? this.cutToMaximum(filled.fields, kept, constraints.maxProperties)
      : filled;
  }

  /**
   * Picks, of each set of alternative required names, the first whose fields all exist and are not
   * `readOnly`, and returns their fields.
   */
  private chooseAlternatives<TField extends ITestField>(
    fields: readonly TField[],
    constraints: IObjectConstraintsModel,
  ): ITestFieldSelection<TField> {
    const chosen: TField[] = [];
    for (const { alternatives, isExclusive } of constraints.requiredAlternatives) {
      const alternative = alternatives
        .filter((names) => !isExclusive || !this.completesAnother(names, alternatives))
        .map((names) => names.map((name) => fields.find(({ wireName }) => wireName === name)))
        .find((members) => members.every((field) => field !== undefined && !field.isReadOnly));
      if (alternative === undefined) {
        const sets = alternatives.map((names) => names.join(' and ')).join(', or ');
        return {
          fields: chosen,
          refusal: `an object that needs ${sets}, which no property gives`,
          isOmittable: false,
        };
      }
      chosen.push(...alternative.flatMap((field) => (field === undefined ? [] : [field])));
    }
    return { fields: chosen, refusal: null, isOmittable: false };
  }

  /**
   * Whether filling one alternative also completes another of its set, which a `oneOf` forbids, so
   * the next alternative is tried (`oneOf: [{required: [a, b]}, {required: [a]}]` takes `[a]`).
   */
  private completesAnother(
    names: readonly string[],
    alternatives: ReadonlyArray<readonly string[]>,
  ): boolean {
    return alternatives.some(
      (other) => other !== names && other.every((name) => names.includes(name)),
    );
  }

  /**
   * Lists the alternatives of each exclusive (`oneOf`) set other than the one filled, which the
   * value must not complete too.
   */
  private listExcludedAlternatives(
    constraints: IObjectConstraintsModel,
    keptNames: readonly string[],
  ): ReadonlyArray<readonly string[]> {
    return constraints.requiredAlternatives
      .filter(({ isExclusive }) => isExclusive)
      .flatMap(({ alternatives }) => {
        const filled = alternatives.find((names) =>
          names.every((name) => keptNames.includes(name)),
        );
        return alternatives.filter((names) => names !== filled);
      });
  }

  /**
   * Leaves out, of each forbidden set the selection completes, its last member in field order that
   * is not kept; refuses a set whose selected members are all kept.
   */
  private leaveOutForbidden<TField extends ITestField>(
    selected: readonly TField[],
    kept: readonly TField[],
    forbiddenSets: ReadonlyArray<readonly string[]>,
  ): ITestFieldSelection<TField> {
    let remaining = [...selected];
    for (const names of forbiddenSets) {
      const members = remaining.filter(({ wireName }) => names.includes(wireName));
      if (members.length === names.length) {
        const leftOut = members.filter((field) => !kept.includes(field)).at(-1);
        if (leftOut === undefined) {
          return {
            fields: remaining,
            refusal: `an object whose required ${names.join(', ')} are forbidden together`,
            isOmittable: false,
          };
        }
        remaining = remaining.filter((field) => field !== leftOut);
      }
    }
    return { fields: remaining, refusal: null, isOmittable: false };
  }

  /**
   * Adds unfilled fields that are not `readOnly`, in field order, until there are `minProperties`,
   * skipping one that would complete a forbidden set; refuses when too few can be added.
   */
  private fillToMinimum<TField extends ITestField>(
    fields: readonly TField[],
    selected: readonly TField[],
    minProperties: number | null,
    forbiddenSets: ReadonlyArray<readonly string[]>,
  ): ITestFieldSelection<TField> {
    if (minProperties === null) {
      return { fields: [...selected], refusal: null, isOmittable: false };
    }
    const filled = [...selected];
    for (const field of fields) {
      const names = [...filled.map(({ wireName }) => wireName), field.wireName];
      const completesSet = forbiddenSets.some((set) => set.every((name) => names.includes(name)));
      const isAddable = !filled.includes(field) && !field.isReadOnly && !completesSet;
      if (filled.length < minProperties && isAddable) {
        filled.push(field);
      }
    }
    const ordered = fields.filter((field) => filled.includes(field));
    return {
      fields: ordered,
      refusal:
        ordered.length < minProperties
          ? `an object of at least ${String(minProperties)} properties, more than it can be given`
          : null,
      isOmittable: true,
    };
  }

  /**
   * Leaves optional fields out, from the last, until there are no more than `maxProperties`;
   * refuses when the kept fields alone are more.
   */
  private cutToMaximum<TField extends ITestField>(
    selected: readonly TField[],
    kept: readonly TField[],
    maxProperties: number | null,
  ): ITestFieldSelection<TField> {
    const optional = selected.filter((field) => !kept.includes(field));
    const excess = maxProperties === null ? 0 : Math.max(selected.length - maxProperties, 0);
    if (excess > optional.length) {
      return {
        fields: [...selected],
        refusal: `an object of at most ${String(maxProperties)} properties with more required`,
        isOmittable: true,
      };
    }
    const leftOut = optional.slice(optional.length - excess);
    return {
      fields: selected.filter((field) => !leftOut.includes(field)),
      refusal: null,
      isOmittable: false,
    };
  }
}
