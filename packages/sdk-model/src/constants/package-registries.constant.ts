/**
 * The name of the npm registry (F39, task 579): the `registry` of the TypeScript package's npm
 * entry, and the `registry` of the publisher that writes its workflow. Declared once, so the model
 * and the publisher cannot disagree.
 */
export const npmRegistry = 'npm';

/**
 * The name of the PyPI registry (F39, task 580): the `registry` of the Python package's PyPI entry,
 * and of the publisher that writes its workflow. Declared once, like `npmRegistry`.
 */
export const pypiRegistry = 'pypi';
