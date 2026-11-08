/**
 * The phase 1 milestones a parity case can be due at, in delivery order.
 *
 * @remarks
 * The order of the members is the order of delivery: {@link milestoneOrder} reads it, so a case due
 * at an earlier member is due before a later one.
 */
export enum Milestone {
  m0 = 'M0',
  m1 = 'M1',
  m2a = 'M2a',
  m2b = 'M2b',
  m2c = 'M2c',
  m2 = 'M2',
  m3 = 'M3',
}
