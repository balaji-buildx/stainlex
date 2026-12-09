#!/usr/bin/env node
// brain-index: rebuilds agent-brain/INDEX.md from each memory's front-matter, and checks the brain.
//
//   node agent-brain/bin/brain-index.mjs           rebuild INDEX.md, then check
//   node agent-brain/bin/brain-index.mjs --check   check only (exit 1 on any problem)
//
// Checks: front-matter present with id/title/type/tags/updated; id matches the file name; no duplicate ids;
// every [[link]] and `related:` id resolves; files stay under 120 lines; and a privacy scan, because this folder
// ships in a public repository (no emails, no personal or machine paths, no secrets, no unrelated-company names).
// No dependencies: plain Node 20+.

import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import console from 'node:console';
import process from 'node:process';

const brainRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const memoriesRoot = join(brainRoot, 'memories');
const checkOnly = process.argv.includes('--check');
const MAX_LINES = 120;
const TYPES = ['preference', 'process', 'project', 'pitfall', 'reference', 'website'];

/** Terms that must never appear in the brain (personal data, secrets, other employers' internals). */
const FORBIDDEN = [
  { name: 'email address', pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { name: 'Windows user path', pattern: /[A-Za-z]:\\Users\\/i },
  { name: 'home path', pattern: /\/(?:home|Users)\/[a-z]/i },
  { name: 'secret-like token', pattern: /\b(?:sk|pk|ghp|gho|xox[abp])[-_][A-Za-z0-9]{16,}\b/ },
  { name: 'private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

// Names that must not leak (the maintainer's other employers, clients, products, their own name) stay out of the
// public repo: one term per line in the git-ignored file `agent-brain/.private-terms`.
try {
  const terms = readFileSync(join(brainRoot, '.private-terms'), 'utf8')
    .split(/\r?\n/)
    .map((term) => term.trim())
    .filter((term) => term && !term.startsWith('#'));
  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    FORBIDDEN.push({ name: 'private term', pattern: new RegExp(`\\b${escaped}\\b`, 'i') });
  }
} catch {
  console.warn('brain-index: no agent-brain/.private-terms file; private-name scan skipped.');
}

function listMemoryFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return listMemoryFiles(full);
    return entry.endsWith('.md') ? [full] : [];
  });
}

function parseFrontMatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split('\n')) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value.startsWith('"') && value.endsWith('"')) value = JSON.parse(value);
    fields[kv[1]] = value.startsWith('[')
      ? value
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : value;
  }
  return { fields, body: text.slice(match[0].length) };
}

const problems = [];
const memories = [];
for (const file of listMemoryFiles(memoriesRoot)) {
  const rel = relative(brainRoot, file).split('\\').join('/');
  const text = readFileSync(file, 'utf8');
  const parsed = parseFrontMatter(text.replace(/\r\n/g, '\n'));
  if (!parsed) {
    problems.push(`${rel}: no front-matter`);
    continue;
  }
  const { fields, body } = parsed;
  for (const key of ['id', 'title', 'type', 'tags', 'updated'])
    if (!fields[key]) problems.push(`${rel}: missing ${key}`);
  if (fields.id && fields.id !== basename(file, '.md'))
    problems.push(`${rel}: id "${fields.id}" does not match file name`);
  if (fields.type && !TYPES.includes(fields.type))
    problems.push(`${rel}: unknown type "${fields.type}"`);
  const lines = text.split('\n').length;
  if (lines > MAX_LINES) problems.push(`${rel}: ${lines} lines (max ${MAX_LINES}); split it`);
  if (text.includes('\r\n')) problems.push(`${rel}: CRLF line endings; use LF`);
  for (const rule of FORBIDDEN) {
    const hit = rule.pattern.exec(text);
    if (hit) problems.push(`${rel}: privacy scan: ${rule.name} ("${hit[0]}")`);
  }
  const links = [...body.matchAll(/\[\[([a-z0-9-]+)\]\]/g)].map((m) => m[1]);
  memories.push({
    rel,
    folder: rel.split('/')[1],
    ...fields,
    related: fields.related ?? [],
    links,
  });
}

const ids = new Map();
for (const m of memories) {
  if (ids.has(m.id)) problems.push(`duplicate id "${m.id}": ${ids.get(m.id)} and ${m.rel}`);
  ids.set(m.id, m.rel);
}
for (const m of memories) {
  for (const ref of [...m.related, ...m.links])
    if (!ids.has(ref)) problems.push(`${m.rel}: link to unknown id "${ref}"`);
}

for (const top of ['README.md', 'AGENTS.md', 'PLAN.md']) {
  try {
    const text = readFileSync(join(brainRoot, top), 'utf8');
    for (const rule of FORBIDDEN) {
      const hit = rule.pattern.exec(text);
      if (hit) problems.push(`${top}: privacy scan: ${rule.name} ("${hit[0]}")`);
    }
  } catch {
    problems.push(`${top}: missing`);
  }
}

if (!checkOnly) {
  const sections = [
    ['preferences', 'Preferences: how the maintainer works'],
    ['process', 'Process: how work runs on this project'],
    ['project', 'Project: stainlex state and decisions'],
    ['pitfalls', 'Pitfalls: what bit us, and the fix'],
    ['reference', 'Reference: where things live'],
    ['website', 'Website: the marketing site'],
  ];
  const out = [
    '# Agent brain index',
    '',
    "Generated by `node agent-brain/bin/brain-index.mjs` from each memory's front-matter. Do not edit by hand.",
    '',
    `${memories.length} memories. Start with [README.md](README.md) and [AGENTS.md](AGENTS.md).`,
    '',
  ];
  for (const [folder, heading] of sections) {
    const group = memories
      .filter((m) => m.folder === folder)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (group.length === 0) continue;
    out.push(`## ${heading}`, '');
    for (const m of group) out.push(`- [${m.title}](${m.rel}) \`${m.id}\` _${m.tags.join(', ')}_`);
    out.push('');
  }
  writeFileSync(join(brainRoot, 'INDEX.md'), out.join('\n'), 'utf8');
  console.log(`INDEX.md written: ${memories.length} memories.`);
}

if (problems.length > 0) {
  console.error(`brain-index: ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`brain-index: OK (${memories.length} memories, links resolve, privacy scan clean).`);
