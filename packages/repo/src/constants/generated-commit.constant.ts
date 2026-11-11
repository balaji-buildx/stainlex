/** The directory F37 protects with `keep_files`: regeneration never writes to it. */
export const examplesDirectory = 'examples';

/** The trailer naming the generator's version (M6 decision 4; the name is a stainlex choice, F37). */
export const generatorTrailerKey = 'Stainlex-Generator';

/** The trailer naming the spec's MD5 (M6 decision 4; the name is a stainlex choice, F37). */
export const specHashTrailerKey = 'Stainlex-Spec-Hash';

/** The trailer naming the config's MD5 (M6 decision 4; the name is a stainlex choice, F37). */
export const configHashTrailerKey = 'Stainlex-Config-Hash';

/** The generated commit's subject and body: stainlex's own wording (UNCONFIRMED against Stainless), fixed so the commit is deterministic. */
export const generatedCommitText = 'chore: update generated SDK';

/**
 * The trailer an integrated commit carries, naming the generated commit it brings in (M6 design
 * §3.2.3; the name is a stainlex choice, UNCONFIRMED against Stainless). The queue is read from it.
 */
export const generatedCommitTrailerKey = 'Stainlex-Generated-Commit';

/** The branch that holds pure generator output and nothing else (F37 branch table). */
export const generatedBranch = 'generated';

/** The remote that `build --integrate` reads the production repository's address from and pushes to: stainlex's own choice, UNCONFIRMED. */
export const productionRemote = 'origin';
