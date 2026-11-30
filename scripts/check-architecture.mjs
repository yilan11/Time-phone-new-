#!/usr/bin/env node
/** Dependency-free checks for contracts already explicit in the static shell. */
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
const paths = new Set(files.map((p) => relative(root, p).replaceAll('\\', '/')));
const html = readFileSync(join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)].map(m => m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]).filter(Boolean);
const styles = [...html.matchAll(/<link\b([^>]*)>/gi)].filter(m => /\brel\s*=\s*["']stylesheet["']/i.test(m[1])).map(m => m[1].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]).filter(Boolean);
function checkRef(source, kind) {
  if (/^(?:[a-z]+:)?\/\//i.test(source) || source.startsWith('data:') || source.startsWith('#')) return;
  const path = decodeURIComponent(source.split(/[?#]/, 1)[0]).replace(/^\.\//, '');
  if (!paths.has(path)) errors.push(`${kind} reference missing: ${source}`);
}
function checkRelativeRef(source, kind, fromFile) {
  if (!source || source.includes('${') || source.includes('{{') || /^var\(/i.test(source.trim()) ||
      /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(source) || source.startsWith('#')) return;
  let pathname;
  try { pathname = decodeURIComponent(source.split(/[?#]/, 1)[0]); }
  catch { errors.push(`${kind} reference has invalid URL encoding in ${fromFile}: ${source}`); return; }
  if (!pathname) return;
  const absolute = pathname.startsWith('/')
    ? resolve(root, `.${pathname}`)
    : resolve(dirname(join(root, fromFile)), pathname);
  const target = relative(root, absolute).replaceAll('\\\\', '/');
  if (target === '..' || target.startsWith('../') || !paths.has(target)) {
    errors.push(`${kind} reference missing from ${fromFile}: ${source}`);
  }
}
function checkCssUrls(source, fromFile) {
  for (const match of source.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) {
    const value = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (value) cssUrlCount++;
    checkRelativeRef(value, 'CSS asset', fromFile);
  }
}
if (new Set(scripts).size !== scripts.length) errors.push('duplicate script reference in index.html');
scripts.forEach(s => checkRef(s, 'script'));
styles.forEach(s => checkRef(s, 'stylesheet'));
report(`index.html references: ${scripts.length} scripts, ${styles.length} stylesheets`);

let htmlResourceCount = 0;
let cssUrlCount = 0;
for (const file of files.filter(path => extname(path) === '.html')) {
  const relFile = relative(root, file).replaceAll('\\\\', '/');
  const source = readFileSync(file, 'utf8');
  for (const tag of source.matchAll(/<(script|iframe|img|source|audio|video|link|object|embed|track)\b([^>]*)>/gi)) {
    const name = tag[1].toLowerCase();
    const attributePattern = name === 'link'
      ? /\bhref\s*=\s*(["'])(.*?)\1/i
      : name === 'object'
        ? /\bdata\s*=\s*(["'])(.*?)\1/i
        : /\bsrc\s*=\s*(["'])(.*?)\1/i;
    const value = tag[2].match(attributePattern)?.[2];
    if (!value) continue;
    htmlResourceCount++;
    checkRelativeRef(value, `HTML ${name}`, relFile);
  }
  const inlineStyles = [
    ...[...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map(match => match[1]),
    ...[...source.matchAll(/\bstyle\s*=\s*(["'])([\s\S]*?)\1/gi)].map(match => match[2])
  ];
  for (const css of inlineStyles) checkCssUrls(css, relFile);
}
for (const file of files.filter(path => extname(path) === '.css')) {
  checkCssUrls(readFileSync(file, 'utf8'), relative(root, file).replaceAll('\\\\', '/'));
}
report(`local HTML resource references checked: ${htmlResourceCount}; CSS url() references checked: ${cssUrlCount}`);

const desktopLayoutKey = 'snowfall-desktop-layout-v4';
const layoutOwners = files
  .filter(path => extname(path) === '.js' && !relative(root, path).replaceAll('\\\\', '/').startsWith('tests/'))
  .filter(path => readFileSync(path, 'utf8').includes(desktopLayoutKey))
  .map(path => relative(root, path).replaceAll('\\\\', '/'));
if (layoutOwners.length !== 1 || layoutOwners[0] !== 'desktop.js') {
  errors.push(`desktop layout persistence must be owned only by desktop.js; found: ${layoutOwners.join(', ') || '(none)'}`);
} else {
  report('desktop layout persistence has one runtime owner: desktop.js');
}

const themeStorageKey = 'little-phone-beauty-v1';
const themeOwners = files
  .filter(path => extname(path) === '.js' && !relative(root, path).replaceAll('\\\\', '/').startsWith('tests/'))
  .filter(path => readFileSync(path, 'utf8').includes(themeStorageKey))
  .map(path => relative(root, path).replaceAll('\\\\', '/'));
if (themeOwners.length !== 1 || themeOwners[0] !== 'theme.js') {
  errors.push(`theme persistence must be owned only by theme.js; found: ${themeOwners.join(', ') || '(none)'}`);
} else {
  report('theme persistence has one runtime owner: theme.js');
}

const apiConfigKey = 'little-phone-api-v1';
const runtimeJs = files.filter(path => extname(path) === '.js' && !relative(root, path).replaceAll('\\\\', '/').startsWith('tests/'));
const directApiConfigWrites = runtimeJs
  .filter(path => /localStorage\s*\.\s*(?:setItem|removeItem)\s*\(\s*['"]little-phone-api-v1['"]/.test(readFileSync(path, 'utf8')))
  .map(path => relative(root, path).replaceAll('\\\\', '/'));
const ownerSource = readFileSync(join(root, 'app.js'), 'utf8');
if (directApiConfigWrites.length) {
  errors.push(\`little-phone-api-v1 must not be written by literal-key storage calls outside its owner API; found: \${directApiConfigWrites.join(', ')}\`);
}
if (!ownerSource.includes(\`const API_CONFIG_KEY='\${apiConfigKey}'\`) ||
    !/snowfallApiConfig\s*=\s*Object\.freeze\(\{\s*restoreRaw\s*:\s*restoreApiConfigRaw\s*\}\)/.test(ownerSource)) {
  errors.push('app.js must own little-phone-api-v1 and expose the owner-mediated restoreRaw API');
} else if (!directApiConfigWrites.length) {
  report('main text API configuration uses app.js owner API; literal-key direct writes are prohibited');
}

for (const consumer of ['worldbook.js', 'memory.js', 'wardrobe.js']) {
  const source = readFileSync(join(root, consumer), 'utf8');
  if (/window\.comm\b|comm\.contacts\b|comm\.profile\b/.test(source)) {
    errors.push(consumer + ' must use the read-only snowfallCommRead contract');
  } else if (!/snowfallCommRead/.test(source)) {
    errors.push(consumer + ' is missing the read-only communications contract');
  } else {
    report(consumer + ' uses the read-only communications contract');
  }
}

const commBridgeIndex = scripts.indexOf('comm-read-contract.js?v=1');
const appScriptIndex = scripts.findIndex(source => /^app\.js(?:\?|$)/.test(source));
const worldbookScriptIndex = scripts.findIndex(source => /^worldbook\.js(?:\?|$)/.test(source));
if (appScriptIndex < 0 || commBridgeIndex <= appScriptIndex || worldbookScriptIndex <= commBridgeIndex) {
  errors.push('script order must be app.js → comm-read-contract.js → worldbook.js');
} else {
  report('communications read bridge loads after app.js and before worldbook.js');
}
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
if (errors.length) { console.error(`\nFailed (${errors.length}):\n- ${errors.join('\n- ')}`); process.exitCode = 1; }
else console.log('\nArchitecture checks passed.');
