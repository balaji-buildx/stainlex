/**
 * The pyright stainlex's Python output is checked with, as `pyright --version` prints it after
 * `pyright `.
 *
 * @remarks
 * - It is the version both lithic-python and anthropic-sdk-python pin (stack decisions v3, S10), and
 *   the one `tools/seeds/pyright.txt` seeds into `.cache/pyright`.
 * - The baseline compile check (F41) runs on whatever pyright `IToolchain` resolves, so another
 *   version raises one `Toolchain/VersionMismatch` Warning naming both (M18 decision H-2 (d)): a
 *   newer pyright can flag code the pinned one accepts (1.1.414 flags `contextlib.contextmanager` as
 *   deprecated).
 */
export const pinnedPyrightVersion = '1.1.399';
