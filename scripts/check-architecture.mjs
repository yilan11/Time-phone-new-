#!/usr/bin/env node
/** Dependency-free checks for contracts already explicit in the static shell. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const report = (message) => console.log(`✓ ${message}`);
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === '.git' || name === 'node_modules') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const files = walk(root);
const paths = new Set(files.map((p) => relative(root, p).replaceAll('\\', '/')));
const html = readFileSync(join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)].map(m => m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]).filter(Boolean);
const styles = [...html.matchAll(/<link\b([^>]*)>/gi)].filter(m => /\brel\s*=\s*["']stylesheet["']/i.test(m[1])).map(m => m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]).filter(Boolean);
function checkRef(source, kind) {
  if (/^(?:[a-z]+:)?\/\//i.test(source) || source.startsWith('data:') || source.startsWith('#')) return;
  const path = decodeURIComponent(source.split(/[?#]/, 1)[0]).replace(/^\.\//, '');
  if (!paths.has(path)) errors.push(`${kind} reference missing: ${source}`);
}
if (new Set(scripts).size !== scripts.length) errors.push('duplicate script reference in index.html');
scripts.forEach(s => checkRef(s, 'script'));
styles.forEach(s => checkRef(s, 'stylesheet'));
report(`index.html references: ${scripts.length} scripts, ${styles.length} stylesheets`);
let jsCount = 0;
for (const path of files.filter(p => extname(p) === '.js')) {
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  jsCount++;
  if (result.status !== 0) errors.push(`JS syntax error in ${relative(root, path)}: ${result.stderr || result.stdout}`);
}
report(`JavaScript syntax checked: ${jsCount} files`);
let inlineCount = 0;
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
  if (/\bsrc\s*=/i.test(m[1])) continue;
  try { new vm.Script(m[2], { filename: 'index.html:inline-script' }); inlineCount++; }
  catch (error) { errors.push(`inline JS syntax error: ${error.message}`); }
}
report(`index.html inline scripts checked: ${inlineCount}`);

// Binary assets: no byte-identical duplicates, and every local image path referenced in source exists.
const imageExt = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const imageFiles = files.filter(p => imageExt.has(extname(p).toLowerCase()));
const byHash = new Map();
for (const path of imageFiles) {
  const hash = createHash('sha256').update(readFileSync(path)).digest('hex');
  const rel = relative(root, path).replaceAll('\\', '/');
  byHash.set(hash, [...(byHash.get(hash) || []), rel]);
}
for (const group of byHash.values()) if (group.length > 1) errors.push(`byte-identical images: ${group.join(', ')}`);
report(`images checked for duplicates: ${imageFiles.length} files`);
const sourceExt = new Set(['.js', '.html', '.css', '.webmanifest']);
let imageRefCount = 0;
for (const path of files.filter(p => sourceExt.has(extname(p)) && !relative(root, p).startsWith('vendor'))) {
  const text = readFileSync(path, 'utf8');
  for (const m of text.matchAll(/(?<![\w./:-])((?:\.\/)?(?:[\w-]+\/)*[\w-]+\.(?:png|jpe?g|webp|gif))(?![\w])/gi)) {
    const ref = m[1].replace(/^\.\//, '');
    const base = dirname(relative(root, path)).replaceAll('\\', '/');
    const candidates = [ref, base === '.' ? ref : `${base}/${ref}`];
    imageRefCount++;
    if (!candidates.some(c => paths.has(c))) errors.push(`image reference missing in ${relative(root, path)}: ${m[1]}`);
  }
}
report(`local image references checked: ${imageRefCount}`);
if (errors.length) { console.error(`\nFailed (${errors.length}):\n- ${errors.join('\n- ')}`); process.exitCode = 1; }
else console.log('\nArchitecture checks passed.');
