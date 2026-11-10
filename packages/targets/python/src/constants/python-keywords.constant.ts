/**
 * Python 3's reserved keywords (`keyword.kwlist`), which no generated identifier may be: an argument,
 * option or field named after one would not parse.
 */
export const pythonKeywords: readonly string[] = [
  'False',
  'None',
  'True',
  'and',
  'as',
  'assert',
  'async',
  'await',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'try',
  'while',
  'with',
  'yield',
];

/**
 * The type names a nested type may not take in Python: the keywords spelled like a type, PascalCase,
 * which a class of that name would shadow or fail to declare. Nested type naming (F7) reads them
 * through `ITargetWriter.reservedTypeNames`.
 */
export const reservedTypeNames: readonly string[] = pythonKeywords.filter((keyword) =>
  /^[A-Z]/.test(keyword),
);
