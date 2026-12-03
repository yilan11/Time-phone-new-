#!/usr/bin/env node
/** Dependency-free checks for literal repository references and selected established architecture contracts. */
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
const relativePath = path => relative(root, path).replaceAll('\\', '/');
const textOf = path => readFileSync(join(root, path), 'utf8');
const isDynamic = value => value.includes(' || value.includes('{{') || /^var\(/i.test(value);
function localTarget(source, from) {
  const value = source.trim();
  if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value) || isDynamic(value)) return null;
  const raw = value.split(/[?#]/, 1)[0];
  if (!raw || raw === '/') return null;
  const pathname = decodeURIComponent(raw);
  return relativePath(resolve(root, pathname.startsWith('/') ? '.' + pathname : join(dirname(from), pathname)));
}
function checkRef(source, kind, from) {
  try {
    const target = localTarget(source, from);
    if (target === null) return;
    if (target === '..' || target.startsWith('../')) {
      errors.push(kind + ' reference escapes repository in ' + from + ': ' + source);
    } else if (!paths.has(target) && !paths.has(join(target, 'index.html').replaceAll('\\', '/'))) {
      errors.push(kind + ' reference missing in ' + from + ': ' + source);
    }
  } catch {
    errors.push(kind + ' invalid URL encoding in ' + from + ': ' + source);
  }
}

let cssRefCount = 0;
function checkCss(source, from) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi)) {
    cssRefCount++;
    checkRef(m[1] ?? m[2], 'CSS @import', from);
  }
  for (const m of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) {
    cssRefCount++;
    checkRef(m[1] ?? m[2] ?? m[3], 'CSS url()', from);
  }
}

const jsTypes = new Set(['', 'module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript']);
const resourceAttrs = {
  script: ['src'], link: ['href'], iframe: ['src'], img: ['src'], source: ['src'],
  audio: ['src'], video: ['src', 'poster'], track: ['src'], object: ['data'], embed: ['src'], a: ['href']
};
function attributes(source) {
  const attrs = new Map();
  for (const m of source.matchAll(/([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g)) {
    attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}
let htmlCount = 0, htmlRefCount = 0, cssCount = 0, inlineCount = 0;
let shellScripts = [];
for (const file of files) {
  const from = relativePath(file), ext = extname(file).toLowerCase();
  if (ext === '.css') {
    checkCss(readFileSync(file, 'utf8'), from);
    cssCount++;
    continue;
  }
  if (ext !== '.html' && ext !== '.htm') continue;
  htmlCount++;
  const source = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  // Strip script/style bodies before inspecting markup; strings inside JavaScript
  // are not literal HTML resources. Dynamic templates remain a browser concern.
  const markup = source
    .replace(/(<script\b[^>]*>)([\s\S]*?)<\/script\s*>/gi, (_, tag, body) => {
      const attrs = attributes(tag.slice(7, -1));
      const type = (attrs.get('type') || '').trim().toLowerCase();
      if (!attrs.has('src') && jsTypes.has(type)) {
        inlineCount++;
        try {
          if (type === 'module') {
            const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: body, encoding: 'utf8' });
            if (result.status !== 0) errors.push('inline module JS syntax error in ' + from + ': ' + (result.stderr || result.error || 'unknown error'));
          } else new vm.Script(body, { filename: from + ':inline-script' });
        } catch (error) {
          errors.push('inline JS syntax error in ' + from + ': ' + error.message);
        }
      }
      return tag + '</script>';
    })
    .replace(/(<style\b[^>]*>)([\s\S]*?)<\/style\s*>/gi, (_, tag, body) => {
      checkCss(body, from);
      return tag + '</style>';
    });
  const pageScripts = [];
  for (const match of markup.matchAll(/<([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    const tag = match[1].toLowerCase(), attrs = attributes(match[2]);
    for (const name of resourceAttrs[tag] || []) {
      if (!attrs.has(name)) continue;
      const value = attrs.get(name);
      checkRef(value, 'HTML ' + tag + ' ' + name, from);
      htmlRefCount++;
      if (tag === 'script' && name === 'src') {
        try {
          const target = localTarget(value, from);
          if (target !== null) pageScripts.push(target);
        } catch { /* checkRef already reported the invalid encoding. */ }
      }
    }
    if (attrs.has('style')) checkCss(attrs.get('style'), from);
  }
  if (new Set(pageScripts).size !== pageScripts.length) errors.push('duplicate script reference in ' + from);
  if (from === 'index.html') shellScripts = pageScripts;
}
report('HTML documents checked: ' + htmlCount + '; resource attributes checked: ' + htmlRefCount);
report('CSS files checked: ' + cssCount + '; CSS references checked: ' + cssRefCount);

let jsCount = 0;
for (const path of files.filter(p => /\.(?:js|mjs|cjs)$/i.test(p))) {
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  jsCount++;
  if (result.status !== 0) errors.push('JS syntax error in ' + relativePath(path) + ': ' + (result.stderr || result.error || 'unknown error'));
}
report('JavaScript syntax checked: ' + jsCount + ' files; inline scripts: ' + inlineCount);

// Narrow guardrails for established contracts. This is not an AST or a complete
// data-flow analysis: aliases, computed keys and generic backup writes require
// domain tests and review. Do not mistake literal-key enforcement for that.
const owners = new Map([
  ['snowfall-desktop-layout-v4', 'desktop.js'],
  ['little-phone-beauty-v1', 'theme.js'],
  ['little-phone-api-v1', 'app.js']
]);
for (const file of files.filter(p => /\.(?:js|mjs|cjs)$/i.test(p))) {
  const from = relativePath(file);
  if (/^(?:tests|scripts|vendor|mcp-proxy)\//.test(from)) continue;
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(/\blocalStorage\s*\.\s*(?:setItem|removeItem)\s*\(\s*(['"])([^'"]+)\1/g)) {
    const owner = owners.get(m[2]);
    if (owner && owner !== from) errors.push('storage owner violation in ' + from + ': ' + m[2] + ' belongs to ' + owner);
  }
}
for (const [key, owner] of owners) {
  if (!paths.has(owner) || !textOf(owner).includes(key)) errors.push('missing storage owner contract: ' + key + ' in ' + owner);
}
const consumers = ['worldbook.js', 'memory.js', 'wardrobe.js'];
for (const consumer of consumers) {
  if (!paths.has(consumer)) {
    errors.push('missing communications consumer: ' + consumer);
    continue;
  }
  const source = textOf(consumer);
  if (/\bwindow\s*\.\s*comm\b|\bcomm\s*\.\s*(?:contacts|profile)\b/.test(source) || !/\bsnowfallCommRead\b/.test(source)) {
    errors.push(consumer + ' must use the read-only snowfallCommRead contract');
  }
}
const ordered = (before, after) => shellScripts.indexOf(before) >= 0 && shellScripts.indexOf(after) > shellScripts.indexOf(before);
for (const [before, after] of [
  ['comm-idb.js', 'app.js'], ['app.js', 'comm-read-contract.js'],
  ...consumers.map(consumer => ['comm-read-contract.js', consumer])
]) {
  if (!ordered(before, after)) errors.push('script order must be ' + before + ' -> ' + after);
}
const appSource = paths.has('app.js') ? textOf('app.js') : '';
const settingsSource = paths.has('settings.js') ? textOf('settings.js') : '';
if (!/\bsnowfallApiConfig\b/.test(appSource) || !/\brestoreRaw\b/.test(appSource) ||
    !/\brestoreRawForRollback\b/.test(appSource) || !/\brestoreRawForRollback\b/.test(settingsSource)) {
  errors.push('main API owner apply/rollback contract is missing');
}
report('Selected literal storage ownership, communications consumer and load-order contracts checked');

 + '{') || value.includes('{{') || /^var\(/i.test(value);
function localTarget(source, from) {
  const value = source.trim();
  if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value) || isDynamic(value)) return null;
  const raw = value.split(/[?#]/, 1)[0];
  if (!raw || raw === '/') return null;
  const pathname = decodeURIComponent(raw);
  return relativePath(resolve(root, pathname.startsWith('/') ? '.' + pathname : join(dirname(from), pathname)));
}
function checkRef(source, kind, from) {
  try {
    const target = localTarget(source, from);
    if (target === null) return;
    if (target === '..' || target.startsWith('../')) {
      errors.push(kind + ' reference escapes repository in ' + from + ': ' + source);
    } else if (!paths.has(target) && !paths.has(join(target, 'index.html').replaceAll('\\', '/'))) {
      errors.push(kind + ' reference missing in ' + from + ': ' + source);
    }
  } catch {
    errors.push(kind + ' invalid URL encoding in ' + from + ': ' + source);
  }
}

let cssRefCount = 0;
function checkCss(source, from) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi)) {
    cssRefCount++;
    checkRef(m[1] ?? m[2], 'CSS @import', from);
  }
  for (const m of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) {
    cssRefCount++;
    checkRef(m[1] ?? m[2] ?? m[3], 'CSS url()', from);
  }
}

const jsTypes = new Set(['', 'module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript']);
const resourceAttrs = {
  script: ['src'], link: ['href'], iframe: ['src'], img: ['src'], source: ['src'],
  audio: ['src'], video: ['src', 'poster'], track: ['src'], object: ['data'], embed: ['src'], a: ['href']
};
function attributes(source) {
  const attrs = new Map();
  for (const m of source.matchAll(/([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g)) {
    attrs.set(m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}
let htmlCount = 0, htmlRefCount = 0, cssCount = 0, inlineCount = 0;
let shellScripts = [];
for (const file of files) {
  const from = relativePath(file), ext = extname(file).toLowerCase();
  if (ext === '.css') {
    checkCss(readFileSync(file, 'utf8'), from);
    cssCount++;
    continue;
  }
  if (ext !== '.html' && ext !== '.htm') continue;
  htmlCount++;
  const source = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  // Strip script/style bodies before inspecting markup; strings inside JavaScript
  // are not literal HTML resources. Dynamic templates remain a browser concern.
  const markup = source
    .replace(/(<script\b[^>]*>)([\s\S]*?)<\/script\s*>/gi, (_, tag, body) => {
      const attrs = attributes(tag.slice(7, -1));
      const type = (attrs.get('type') || '').trim().toLowerCase();
      if (!attrs.has('src') && jsTypes.has(type)) {
        inlineCount++;
        try {
          if (type === 'module') {
            const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: body, encoding: 'utf8' });
            if (result.status !== 0) errors.push('inline module JS syntax error in ' + from + ': ' + (result.stderr || result.error || 'unknown error'));
          } else new vm.Script(body, { filename: from + ':inline-script' });
        } catch (error) {
          errors.push('inline JS syntax error in ' + from + ': ' + error.message);
        }
      }
      return tag + '</script>';
    })
    .replace(/(<style\b[^>]*>)([\s\S]*?)<\/style\s*>/gi, (_, tag, body) => {
      checkCss(body, from);
      return tag + '</style>';
    });
  const pageScripts = [];
  for (const match of markup.matchAll(/<([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    const tag = match[1].toLowerCase(), attrs = attributes(match[2]);
    for (const name of resourceAttrs[tag] || []) {
      if (!attrs.has(name)) continue;
      const value = attrs.get(name);
      checkRef(value, 'HTML ' + tag + ' ' + name, from);
      htmlRefCount++;
      if (tag === 'script' && name === 'src') {
        try {
          const target = localTarget(value, from);
          if (target !== null) pageScripts.push(target);
        } catch { /* checkRef already reported the invalid encoding. */ }
      }
    }
    if (attrs.has('style')) checkCss(attrs.get('style'), from);
  }
  if (new Set(pageScripts).size !== pageScripts.length) errors.push('duplicate script reference in ' + from);
  if (from === 'index.html') shellScripts = pageScripts;
}
report('HTML documents checked: ' + htmlCount + '; resource attributes checked: ' + htmlRefCount);
report('CSS files checked: ' + cssCount + '; CSS references checked: ' + cssRefCount);

let jsCount = 0;
for (const path of files.filter(p => /\.(?:js|mjs|cjs)$/i.test(p))) {
  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  jsCount++;
  if (result.status !== 0) errors.push('JS syntax error in ' + relativePath(path) + ': ' + (result.stderr || result.error || 'unknown error'));
}
report('JavaScript syntax checked: ' + jsCount + ' files; inline scripts: ' + inlineCount);

// Narrow guardrails for established contracts. This is not an AST or a complete
// data-flow analysis: aliases, computed keys and generic backup writes require
// domain tests and review. Do not mistake literal-key enforcement for that.
const owners = new Map([
  ['snowfall-desktop-layout-v4', 'desktop.js'],
  ['little-phone-beauty-v1', 'theme.js'],
  ['little-phone-api-v1', 'app.js']
]);
for (const file of files.filter(p => /\.(?:js|mjs|cjs)$/i.test(p))) {
  const from = relativePath(file);
  if (/^(?:tests|scripts|vendor|mcp-proxy)\//.test(from)) continue;
  const source = readFileSync(file, 'utf8');
  for (const m of source.matchAll(/\blocalStorage\s*\.\s*(?:setItem|removeItem)\s*\(\s*(['"])([^'"]+)\1/g)) {
    const owner = owners.get(m[2]);
    if (owner && owner !== from) errors.push('storage owner violation in ' + from + ': ' + m[2] + ' belongs to ' + owner);
  }
}
for (const [key, owner] of owners) {
  if (!paths.has(owner) || !textOf(owner).includes(key)) errors.push('missing storage owner contract: ' + key + ' in ' + owner);
}
const consumers = ['worldbook.js', 'memory.js', 'wardrobe.js'];
for (const consumer of consumers) {
  if (!paths.has(consumer)) {
    errors.push('missing communications consumer: ' + consumer);
    continue;
  }
  const source = textOf(consumer);
  if (/\bwindow\s*\.\s*comm\b|\bcomm\s*\.\s*(?:contacts|profile)\b/.test(source) || !/\bsnowfallCommRead\b/.test(source)) {
    errors.push(consumer + ' must use the read-only snowfallCommRead contract');
  }
}
const ordered = (before, after) => shellScripts.indexOf(before) >= 0 && shellScripts.indexOf(after) > shellScripts.indexOf(before);
for (const [before, after] of [
  ['comm-idb.js', 'app.js'], ['app.js', 'comm-read-contract.js'],
  ...consumers.map(consumer => ['comm-read-contract.js', consumer])
]) {
  if (!ordered(before, after)) errors.push('script order must be ' + before + ' -> ' + after);
}
const appSource = paths.has('app.js') ? textOf('app.js') : '';
const settingsSource = paths.has('settings.js') ? textOf('settings.js') : '';
if (!/\bsnowfallApiConfig\b/.test(appSource) || !/\brestoreRaw\b/.test(appSource) ||
    !/\brestoreRawForRollback\b/.test(appSource) || !/\brestoreRawForRollback\b/.test(settingsSource)) {
  errors.push('main API owner apply/rollback contract is missing');
}
report('Selected literal storage ownership, communications consumer and load-order contracts checked');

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
