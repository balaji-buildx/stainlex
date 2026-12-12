// A CommonJS dependency that requires a Node built-in, which esbuild rewrites to `__require("fs")` in an ES module.
module.exports = () => require('fs').readFileSync;
