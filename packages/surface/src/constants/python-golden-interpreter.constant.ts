/**
 * The CPython the Python surface reader's golden hashes are generated and checked with: uv-managed, so
 * the same version installs on every OS (`uv python install 3.13.5`, as setup-uv does in CI).
 *
 * @remarks
 * The reader writes type text with `ast.unparse`, whose output can differ between Python minors, so a
 * golden holds only for this version (ruling ON-31). The reader itself runs on whatever interpreter
 * `IToolchain` resolves; one run reads a base and a head with that one interpreter.
 */
export const pythonGoldenInterpreterVersion = '3.13.5';
