/**
 * The text of a generated SDK's `scripts/utils/postprocess-files.cjs`: turns the ES module build
 * that `scripts/build` writes to a scratch directory into the package's `.mjs` and `.d.mts` files
 * (F21 acceptance 2, TS-5).
 *
 * @remarks
 * - Each `.js` file becomes `.mjs` and each `.d.ts` becomes `.d.mts`, at the same path under
 *   `dist`. Other files, such as maps, are not copied: the ES module pass writes none.
 * - Each relative specifier (`from`, a side-effect `import` and a dynamic or type `import()`) is
 *   rewritten to the file it resolves to, because Node's ES module resolver needs the full name:
 *   `./core/error` becomes `./core/error.mjs`, and a directory such as `./resources` becomes
 *   `./resources/index.mjs`. A `.d.mts` file gets the same rewrite, naming the `.mjs` file,
 *   beside which a `nodenext` consumer finds its `.d.mts` declarations.
 * - A specifier that resolves to no file fails the build, naming the file and the specifier, so
 *   a broken import never ships.
 * - The script does not parse JavaScript; it rewrites line by line. A line that starts a comment
 *   (`//`, `/*` or a JSDoc `*`) is left alone, so a doc example never fails the build. Limits: a
 *   `from './x'` inside a string literal, or after code on a line, is still rewritten (or fails
 *   when it resolves to nothing), and a specifier on a different line from its `from` is missed.
 *   tsc's output writes each import on one line and generated code holds no such strings.
 * - This rewrite is stainlex's own, standing in for `tsc-multi`, which writes the extensions itself
 *   (TS-5: no new devDependency). AN's `postprocess-files.cjs` does other work, stripping
 *   reference directives and writing the `exports` map (AN-M2c 5); stainlex writes the map into
 *   `package.json` when it generates the SDK.
 * - The text is a raw template literal for its regular expressions' backslashes, so it contains no
 *   backtick and no placeholder.
 */
export const sdkPostprocessScript = String.raw`// Turns the ES module build in <build directory> into .mjs and .d.mts files in <dist directory>,
// with every relative specifier naming the file it resolves to.
//
// Usage: node scripts/utils/postprocess-files.cjs <build directory> <dist directory>
'use strict';

const fs = require('fs');
const path = require('path');

const relativeSpecifier = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}(?:\/[^'"]*)?)\2/g;

// A line that starts a comment (//, /* or a JSDoc *): an example import there is not code.
const commentLine = /^\s*(\/\/|\/\*|\*)/;

// A specifier names the .mjs file in a .d.mts file too: TypeScript reads the .d.mts beside it.
const specifierExtension = '.mjs';

const moduleExtensions = [
  { source: '.d.ts', target: '.d.mts' },
  { source: '.js', target: '.mjs' },
];

function listFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(entryPath) : [entryPath];
  });
}

function resolveSpecifier(file, specifier, extension) {
  const target = path.resolve(path.dirname(file), specifier);
  if (fs.existsSync(target + extension.source)) {
    return specifier + specifierExtension;
  }
  if (fs.existsSync(path.join(target, 'index' + extension.source))) {
    return specifier.replace(/\/?$/, '/index' + specifierExtension);
  }
  throw new Error(file + ": cannot resolve '" + specifier + "'");
}

function rewriteLine(line, file, extension) {
  return line.replace(relativeSpecifier, (match, keyword, quote, specifier) =>
    keyword + quote + resolveSpecifier(file, specifier, extension) + quote,
  );
}

function postprocess(buildDirectory, distDirectory) {
  for (const file of listFiles(buildDirectory)) {
    const extension = moduleExtensions.find(({ source }) => file.endsWith(source));
    if (extension === undefined) {
      continue;
    }
    const code = fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => (commentLine.test(line) ? line : rewriteLine(line, file, extension)))
      .join('\n');
    const modulePath = path.relative(buildDirectory, file).slice(0, -extension.source.length);
    const target = path.join(distDirectory, modulePath + extension.target);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, code);
  }
}

const [buildDirectory, distDirectory] = process.argv.slice(2);
postprocess(path.resolve(buildDirectory), path.resolve(distDirectory));
`;
