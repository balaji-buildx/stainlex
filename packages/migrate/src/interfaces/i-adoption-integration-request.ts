import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { IGitIdentity } from '@stainlex/repo';

import type { IAdoptionDrift } from './i-adoption-drift.js';
import type { IAdoptionInputCandidate } from './i-adoption-input-candidate.js';
import type { IAdoptionInputPinning } from './i-adoption-input-pinning.js';
import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `adopt` step 5 commits and integrates: the scratch clone with T1 written over G0, and what
 * G1's message records.
 */
export interface IAdoptionIntegrationRequest {
  /** The scratch clone, whose working tree holds T1 (`AdoptionWorkspaceService.writeRegeneratedTree`). */
  clonePath: string;
  /** The repository's layout: `generatedRef` is G0, `integratedRef` is N0. */
  layout: IAdoptionLayout;
  /** The target T1 was built for, which picks the AST merge's grammars. */
  target: string;
  /** G1's author, from `--bot-identity`: the customer's codegen bot (M7 design §3.3 step 5). */
  botIdentity: IGitIdentity;
  /** The stainlex version, written in G1's body and its `Stainlex-Generator` trailer. */
  generatorVersion: string;
  /** The pinned S and C, whose raw-byte MD5s G1's hash trailers record. */
  candidate: IAdoptionInputCandidate;
  /** The input-pinning ladder's trace, written in G1's body. */
  inputPinning: IAdoptionInputPinning;
  /** The classified drift D = diff(G0, T1), summarised in G1's body. */
  drift: IAdoptionDrift;
  /** Receives the AST merge's notes for a pick that landed. */
  collector: DiagnosticCollector;
}
