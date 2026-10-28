#!/usr/bin/env node
// Serves this repo's markdown files (README.md, wiki/) as a browsable website.
// Usage: node tools/serve-wiki.js [port]

const http = require("http");
const fs = require("fs");
const path = require("path");
const { marked } = require("marked");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.argv[2] || process.env.PORT || 3100);

function listMarkdownFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listMarkdownFiles(full, base));
    } else if (entry.name.endsWith(".md")) {
      out.push(path.relative(base, full).split(path.sep).join("/"));
    }
  }
  return out.sort();
}

function buildTree(files) {
  const root = {};
  for (const file of files) {
    const parts = file.split("/");
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      node.dirs = node.dirs || {};
      node.dirs[parts[i]] = node.dirs[parts[i]] || {};
      node = node.dirs[parts[i]];
    }
    node.files = node.files || [];
    node.files.push(parts[parts.length - 1]);
  }
  return root;
}

function renderTree(node, prefix = "") {
  let html = "<ul>";
  for (const dirName of Object.keys(node.dirs || {}).sort()) {
    html += `<li class="dir"><details open><summary>${escapeHtml(dirName)}</summary>${renderTree(node.dirs[dirName], `${prefix}${dirName}/`)}</details></li>`;
  }
  for (const fileName of (node.files || []).sort()) {
    const relPath = `${prefix}${fileName}`;
    html += `<li class="file"><a href="/${relPath}">${escapeHtml(fileName)}</a></li>`;
  }
  html += "</ul>";
  return html;
}

function escapeHtml(str) {
  return str.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

function page(title, sidebar, body) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; --accent: #FCD748; }
  html, body { margin: 0; height: 100%; overflow: hidden; }
  body { display: flex; font-family: -apple-system, Segoe UI, sans-serif; line-height: 1.6; }
  a { color: var(--accent); }
  nav, main { scrollbar-width: thin; scrollbar-color: var(--accent) transparent; }
  nav::-webkit-scrollbar, main::-webkit-scrollbar { width: 8px; }
  nav::-webkit-scrollbar-track, main::-webkit-scrollbar-track { background: transparent; }
  nav::-webkit-scrollbar-thumb, main::-webkit-scrollbar-thumb { background-color: var(--accent); border-radius: 4px; }
  nav::-webkit-scrollbar-thumb:hover, main::-webkit-scrollbar-thumb:hover { background-color: #e0bd2e; }
  nav { width: 280px; flex-shrink: 0; padding: 1rem; border-right: 1px solid #8884; height: 100vh; overflow-y: auto; box-sizing: border-box; transition: margin-left 0.15s ease; }
  body.nav-collapsed nav { margin-left: -280px; }
  nav a { text-decoration: none; }
  nav a:hover { text-decoration: underline; }
  nav ul { list-style: none; padding-left: 1rem; margin: 0.2rem 0; }
  nav > ul { padding-left: 0; }
  nav li.dir { font-weight: 600; opacity: 0.8; margin-top: 0.4rem; }
  nav details > ul { margin-left: 0; }
  nav summary { cursor: pointer; }
  nav summary::marker { color: #8888; }
  nav .nav-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  #nav-toggle { position: fixed; top: 1rem; left: 1rem; z-index: 10; border: 1px solid #8884; background: transparent; color: inherit; border-radius: 6px; padding: 0.3rem 0.6rem; cursor: pointer; font-size: 0.9rem; }
  body:not(.nav-collapsed) #nav-toggle { left: 290px; transition: left 0.15s ease; }
  main { flex: 1; height: 100vh; overflow-y: auto; box-sizing: border-box; }
  main .content { padding: 2rem 3rem; max-width: 860px; margin: 0 auto; }
  pre { background: #8882; padding: 0.8rem; overflow-x: auto; border-radius: 6px; }
  code { background: #8882; padding: 0.1rem 0.3rem; border-radius: 4px; }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; }
  th, td { border: 1px solid #8884; padding: 0.4rem 0.8rem; }
  blockquote { border-left: 3px solid #8888; margin-left: 0; padding-left: 1rem; opacity: 0.85; }
  a.home { font-weight: 700; }
  details.front-matter { font-size: 0.85rem; opacity: 0.75; margin-bottom: 1rem; }
  details.front-matter pre { white-space: pre-wrap; word-break: break-word; }
</style>
</head>
<body>
<button id="nav-toggle" onclick="document.body.classList.toggle('nav-collapsed');localStorage.setItem('nav-collapsed',document.body.classList.contains('nav-collapsed'))">☰</button>
<nav><div class="nav-header"><a class="home" href="/">stainlex</a></div>${sidebar}</nav>
<main><div class="content">${body}</div></main>
<script>if(localStorage.getItem('nav-collapsed')==='true')document.body.classList.add('nav-collapsed');</script>
</body>
</html>`;
}

function rewriteMdLinks(html) {
  return html.replace(/href="([^"]+\.md)(#[^"]*)?"/g, (match, href, hash) => {
    if (/^[a-z]+:\/\//i.test(href)) return match;
    return `href="${href}${hash || ""}"`;
  });
}

// Wiki pages open with YAML front-matter; show it as a collapsed block instead of letting marked
// render it as a setext heading.
function renderMarkdown(md) {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  const html = rewriteMdLinks(marked.parse(match ? md.slice(match[0].length) : md));
  if (!match) return html;
  return `<details class="front-matter"><summary>Page metadata</summary><pre>${escapeHtml(match[1])}</pre></details>${html}`;
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);

  if (urlPath === "/") {
    const files = listMarkdownFiles(ROOT);
    const sidebar = renderTree(buildTree(files));
    const readmePath = path.join(ROOT, "README.md");
    const body = fs.existsSync(readmePath)
      ? renderMarkdown(fs.readFileSync(readmePath, "utf8"))
      : "<p>Select a page from the sidebar.</p>";
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(page("stainlex", sidebar, body));
    return;
  }

  const filePath = path.join(ROOT, urlPath);
  if (
    !filePath.startsWith(ROOT) ||
    !filePath.endsWith(".md") ||
    !fs.existsSync(filePath)
  ) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }

  const files = listMarkdownFiles(ROOT);
  const sidebar = renderTree(buildTree(files));
  const md = fs.readFileSync(filePath, "utf8");
  const body = renderMarkdown(md);
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(page(urlPath.slice(1), sidebar, body));
});

server.listen(PORT, () => {
  console.log(`Serving ${ROOT} at http://localhost:${PORT}`);
});
