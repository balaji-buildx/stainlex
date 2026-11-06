import { ContractRow } from '@stainlex/conformance';

/**
 * The contract rows the conformance row audit counts: every F20 row except
 * {@link ContractRow.harness}, in the enum's order (MB-14).
 *
 * @remarks
 * Derived from the enum, never listed by hand, so a row added to `ContractRow` is audited at once.
 * An unfiltered `stainlex conformance` run fails when one of these has no passing scenario, and the
 * pretty summary's `rows covered k/N` counts against its length.
 */
export const auditedContractRows: readonly ContractRow[] = Object.values(ContractRow).filter(
  (row) => row !== ContractRow.harness,
);
