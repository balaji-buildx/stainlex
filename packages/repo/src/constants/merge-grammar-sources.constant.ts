import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import { PythonMergeGrammar } from '../services/python.merge-grammar.js';
import { TypeScriptMergeGrammar } from '../services/typescript.merge-grammar.js';

/**
 * The grammars the AST merge settles conflicts with (F37, M6 tasks 561–563), one line each. A file
 * whose extension none covers goes to the conflict review.
 */
export const mergeGrammarSources: readonly IMergeGrammarSource[] = [
  TypeScriptMergeGrammar.source,
  { extensions: ['.py'], load: async () => PythonMergeGrammar.load() },
];
