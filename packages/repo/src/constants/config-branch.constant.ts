/**
 * The prefix of the branch that holds a config branch's generated output: `codegen/<B>` (F37 branch
 * table; F40). It never holds custom code.
 */
export const codegenBranchPrefix = 'codegen/';

/**
 * The prefix of the branch that carries a config branch's generated output with the custom code it
 * inherits from its parent: `integrated/<B>` (F37 branch table; F40).
 */
export const integratedBranchPrefix = 'integrated/';

/**
 * The trailer the commit that copies a config branch's own custom code onto its parent carries:
 * `<B> <the B commit copied>`, so a later merge finds `<B>`'s own copies by name (ON-63). Branch
 * names hold no space. It is never `Stainlex-Generated-Commit`, so the
 * parent's queue base is not moved by it (the name is a stainlex choice, UNCONFIRMED against
 * Stainless).
 */
export const configBranchTrailerKey = 'Stainlex-Config-Branch-Commit';

/** The subject of that copy, followed by `'<B>'`: stainlex's own wording, UNCONFIRMED. */
export const configBranchCopyText = 'chore: copy custom code from a config branch';
