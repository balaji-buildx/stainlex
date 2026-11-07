/**
 * Why a scalar composed with an object, array, union or model part gives no value
 * (`ScalarCompositionService.resolveScalarComposition`). One text, read by the rule that decides it
 * and by the test value that leaves such a composition out (F35, task 124), so neither keeps a copy.
 */
export const scalarWithMemberPartsRefusal =
  'a scalar is composed with an object, array, union or model part';
