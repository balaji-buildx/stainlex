import type { IParameterModel, IPropertyModel } from '@stainlex/sdk-model';

/** The wire names a v1 struct writes first in their group, in this order (UNCONFIRMED beyond the two). */
const leadingWireNames: readonly string[] = ['id', 'token'];

/**
 * Orders a v1 struct's fields: the required ones, then the optional ones; in each group `id` and
 * `token` lead, then the rest in wire-name order.
 *
 * @remarks
 * - The lead is observed: `token` comes first among `Account`'s required fields although `created`
 *   sorts before it (L:account.go:129-137@008aeaf, and its metadata at :196-200), and `id` comes
 *   before `agencyId` (O:route.go:95-97@f279718). With those two set aside, every response struct's
 *   groups in L and O are in wire-name order (task 454 review, I1). A params group leads with
 *   `token` too (L:hold.go:305-307@008aeaf).
 * - UNCONFIRMED: whether that is a rule of these two names or the specs' own order on schemas that
 *   happen to be alphabetised; and which of `id` and `token` leads when a struct has both.
 *
 * @param fields - a model's properties or a method's body fields.
 * @returns them in the order the struct declares them.
 */
export const orderV1Fields = <T extends IPropertyModel | IParameterModel>(
  fields: readonly T[],
): T[] => {
  const rank = ({ wireName }: T): number => {
    const index = leadingWireNames.indexOf(wireName);
    return index < 0 ? leadingWireNames.length : index;
  };
  const byLeadThenWireName = (first: T, second: T): number => {
    const rankDifference = rank(first) - rank(second);
    if (rankDifference !== 0) {
      return rankDifference;
    }
    return first.wireName < second.wireName ? -1 : 1;
  };
  return [
    ...fields.filter(({ isRequired }) => isRequired).sort(byLeadThenWireName),
    ...fields.filter(({ isRequired }) => !isRequired).sort(byLeadThenWireName),
  ];
};
