#!/usr/bin/env node
/**
 * Dependency-free static checks for repository-owned HTML/CSS/JS references.
 * This validates literal local references; runtime-generated URLs/selectors
 * still require browser contracts and are intentionally outside this check.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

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
const paths = new Set(files.map((p) => relative(root, p).replaceAll('\\\\', '/')));
const relativePath = (path) => relative(root, path).replaceAll('\\\\', '/');

function checkRef(source, kind, fromPath) {
  const value = String(source || '').trim();
  if (!value || /^(?:[a-z][a-z0-9+.-]*:)?\\/\\//i.test(value)
      || /^(?:data:|blob:|javascript:|mailto:|tel:)/i.test(value)
      || value.startsWith('#') || value.includes('${') || value.includes('{{')) return;
  let pathname = value.split(/[?#]/, 1)[0];
  if (!pathname) return;
  try { pathname = decodeURIComponent(pathname); }
  catch { errors.push(`invalid URL encoding in ${kind} reference: ${value} (${fromPath})`); return; }
  const candidate = pathname.startsWith('/')
    ? pathname.slice(1)
    : join(dirname(fromPath), pathname);
  const absolute = resolve(root, candidate);
  const normalized = relativePath(absolute);
  if (normalized === '..' || normalized.startsWith('../')) {
    errors.push(`reference escapes repository: ${value} (${fromPath})`);
    return;
  }
  if (!paths.has(normalized)) errors.push(`${kind} reference missing: ${value} (${fromPath})`);
}

function checkCss(source, fromPath) {
  for (const match of source.matchAll(/@import\\s+(?:url\\(\\s*)?["']?([^"'\\s)]+)["']?\\s*\\)?/gi)) {
    checkRef(match[1], 'CSS @import', fromPath);
  }
  for (const match of source.matchAll(/url\\(\\s*["']?([^"')]+)["']?\\s*\\)/gi)) {
    checkRef(match[1], 'CSS url()', fromPath);
  }
}

let htmlCount = 0;
let htmlRefCount = 0;
let inlineCount = 0;
let cssCount = 0;
for (const path of files) {
  const rel = relativePath(path);
  const ext = extname(path).toLowerCase();
  if (ext === '.css') {
    checkCss(readFileSync(path, 'utf8'), rel);
    cssCount++;
    continue;
  }
  if (ext !== '.html' && ext !== '.htm') continue;
  const source = readFileSync(path, 'utf8');
  htmlCount++;

  for (const match of source.matchAll(/<(script|link|iframe|img|source|video|audio|object|embed|a)\\b([^>]*)>/gi)) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const attrName = tag === 'object' ? 'data'
      : tag === 'video' ? 'poster'
      : (tag === 'a' || tag === 'link') ? 'href'
      : 'src';
    const ref = attrs.match(new RegExp('\\\\b' + attrName + '\\\\s*=\\\\s*(["'])(.*?)\\\\1', 'i'));
    if (ref) {
      checkRef(ref[2], `HTML ${tag}`, rel);
      htmlRefCount++;
    }
    const inlineStyle = attrs.match(/\\bstyle\\s*=\\s*(["'])(.*?)\\1/i);
    if (inlineStyle) checkCss(inlineStyle[2], rel);
  }

  for (const style of source.matchAll(/<style\\b[^>]*>([\\s\\S]*?)<\\/style\\s*>/gi)) {
    checkCss(style[1], rel);
  }

  for (const script of source.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi)) {
    const attrs = script[1];
    if (/\\bsrc\\s*=/i.test(attrs)) continue;
    const type = attrs.match(/\\btype\\s*=\\s*(["'])(.*?)\\1/i)?.[2]?.toLowerCase() || '';
    if (type && !['module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'].includes(type)) continue;
    try {
      if (type === 'module') {
        const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: script[2], encoding: 'utf8' });
        if (result.status !== 0) errors.push(`inline module JS syntax error in ${rel}: ${result.stderr || result.stdout}`);
      } else {
        new vm.Script(script[2], { filename: `${rel}:inline-script` });
      }
      inlineCount++;
    } catch (error) {
      errors.push(`inline JS syntax error in ${rel}: ${error.message}`);
    }
  }
}
report(`HTML documents checked: ${htmlCount}; literal local HTML references checked: ${htmlRefCount}`);
report(`CSS files and inline styles checked: ${cssCount} CSS files plus HTML style blocks/attributes`);

let jsCount = 0;
for (const path of files.filter((p) => extname(p) === '.js' || extname(p) === '.mjs')) {
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  jsCount++;
  if (result.status !== 0) errors.push(`JS syntax error in ${relativePath(path)}: ${result.stderr || result.stdout}`);
}
report(`JavaScript syntax checked: ${jsCount} files; inline scripts checked: ${inlineCount}`);

if (errors.length) {
  console.error(`\\nFailed (${errors.length}):\\n- ${errors.join('\\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('\\nArchitecture checks passed.');
}
