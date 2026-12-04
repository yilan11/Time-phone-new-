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
if (paths.has('widget-fit.css')) errors.push('retired widget-fit.css must not return; edit desktop.css or ins.css owners');
const relativePath = path => relative(root, path).replaceAll('\\', '/');
const textOf = path => readFileSync(join(root, path), 'utf8');
const isDynamic = value => value.includes(String.fromCharCode(36, 123)) || value.includes('{{') || /^var\(/i.test(value);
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
    // HTML keeps the first occurrence of a duplicate attribute.
    const name = m[1].toLowerCase();
    if (!attrs.has(name)) attrs.set(name, m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}
let htmlCount = 0, htmlRefCount = 0, cssCount = 0, inlineCount = 0;
const photoPages = new Map(['pw','pl','dc'].map(id => ['widgets/'+id+'.html', id]));
const photoRuntime = 'widgets/photo-widget-runtime.js';
const calendarPages = ['calendar.html', 'calendar-snow.html'];
const calendarRuntime = 'apps/calendar/runtime.js';
const calendarContract = 'apps/calendar/record.js';
const calendarPhotoStore = 'apps/calendar/photo-store.js';
// Narrow guardrails for established contracts. This is not an AST or a complete
// data-flow analysis: aliases, computed keys and generic backup writes require
// domain tests and review. Do not mistake literal-key enforcement for that.
const timetableKey = 'snowfall-app-timetable-v1';
const timetableContract = 'apps/schedule/record.js';
const owners = new Map([
  ['snowfall-desktop-layout-v4', 'desktop.js'],
  ['little-phone-beauty-v1', 'theme.js'],
  ['snowfall-statusbar-v1', 'settings.js'],
  ['little-phone-api-v1', 'app.js'],
  [timetableKey, 'schedule.js'],
  ...['schedule.calendar.v1','schedule.calendar.preferences.v1','schedule.reminded.date'].map(key => [key, calendarRuntime]),
  ...['pwImg1','pwImg2','pwName1','pwName2','plImg1','plImg2','plTxt','dcImg1','dcImg2'].map(key => [key, photoRuntime])
]);
// Selected literal API references and current call shapes; not an AST, scope or
// data-flow analysis. Keep unrelated APIs (e.g. main API rollback) independent.
const calendarRecordConsumers = new Set([calendarContract, calendarRuntime, 'settings.js']);
const calendarPhotoConsumers = new Set([calendarPhotoStore, 'calendar.html', 'settings.js']);
const photoStoreMethods = ['readRaw', 'validBlob', 'save', 'clear'];
function hasPhotoStoreCalls(source, methods) {
  const alias = source.match(/\bconst\s+([A-Za-z_]\w*)\s*=\s*window\s*\.\s*snowfallCalendarPhotoStore\b/)?.[1];
  const receiver = alias
    ? '(?:window\\s*\\.\\s*snowfallCalendarPhotoStore|' + alias + ')'
    : 'window\\s*\\.\\s*snowfallCalendarPhotoStore';
  return methods.every(method => new RegExp('\\b' + receiver + '\\s*(?:\\?\\.|\\.)\\s*' + method + '\\s*\\(').test(source));
}
function checkSourceContracts(source, from) {
  if (/^(?:tests|scripts|vendor|mcp-proxy)\//.test(from)) return;
  if (!calendarRecordConsumers.has(from) && /\bsnowfallCalendarRecord\b/.test(source)) {
    errors.push('calendar record API reference outside registered consumers: ' + from);
  }
  if (!calendarPhotoConsumers.has(from) && /\bsnowfallCalendarPhotoStore\b/.test(source)) {
    errors.push('calendar photo API reference outside registered consumers: ' + from);
  }
  if (from === 'calendar.html' && /\brestoreRawForRollback\b/.test(source)) {
    errors.push('calendar photo UI must not reference privileged raw rollback: ' + from);
  }
  if (from !== calendarPhotoStore && source.includes('snowfall-calendar-photo-v1')) errors.push('calendar photo database literal belongs to '+calendarPhotoStore+': '+from);
  for (const m of source.matchAll(/\blocalStorage\s*\.\s*(?:setItem|removeItem)\s*\(\s*(['"])([^'"]+)\1/g)) {
    const owner = owners.get(m[2]);
    if (owner && owner !== from) errors.push('storage owner violation in ' + from + ': ' + m[2] + ' belongs to ' + owner);
  }
}
const scriptsByPage = new Map();
const scriptModesByPage = new Map();
// The verified classic-script contracts intentionally pin existing execution modes.
// A correct tag position is insufficient when async/module/nomodule changes execution.
function scriptMode(attrs) {
  const type = (attrs.get('type') || '').trim().toLowerCase();
  if (!jsTypes.has(type) || type === 'module' || attrs.has('async') || attrs.has('nomodule') || attrs.has('language')) return 'unsupported';
  return attrs.has('defer') ? 'defer' : 'sync';
}
function requireScriptMode(page, script, expected) {
  const modes = scriptModesByPage.get(page)?.get(script) || [];
  if (modes.length !== 1 || modes[0] !== expected) errors.push('script execution mode in ' + page + ' must be classic ' + expected + ': ' + script);
}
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
  let photoScriptCount = 0;
  let photoStoreLoaded = false, photoStoreConsumer = false, photoStoreCalls = false;
  // Strip script/style bodies before inspecting markup; strings inside JavaScript
  // are not literal HTML resources. Dynamic templates remain a browser concern.
  const markup = source
    .replace(/(<script\b[^>]*>)([\s\S]*?)<\/script\s*>/gi, (_, tag, body) => {
      const attrs = attributes(tag.slice(7, -1));
      const type = (attrs.get('type') || '').trim().toLowerCase();
      if (photoPages.has(from) && jsTypes.has(type)) {
        photoScriptCount++;
        let target = null;
        try { target = localTarget(attrs.get('src') || '', from); } catch {}
        if (target !== photoRuntime || attrs.get('data-photo-widget') !== photoPages.get(from) || body.trim() || type === 'module') {
          errors.push('photo widget must use its canonical runtime and page variant in ' + from);
        }
      }
      if (from === 'calendar.html' && attrs.has('src')) {
        try { if (localTarget(attrs.get('src'),from) === calendarPhotoStore && scriptMode(attrs) === 'sync') photoStoreLoaded = true; } catch {}
      }
      if (!attrs.has('src') && jsTypes.has(type)) {
        if (from === 'calendar.html' && /\bwindow\s*\.\s*snowfallCalendarPhotoStore\b/.test(body)) {
          photoStoreConsumer = true;
          if (hasPhotoStoreCalls(body, photoStoreMethods)) photoStoreCalls = true;
          if (!photoStoreLoaded) errors.push('calendar photo owner must load before inline consumer');
        }
        inlineCount++;
        checkSourceContracts(body, from);
        if (calendarPages.includes(from) && /\b(?:schedule\.calendar\.v1|schedule\.calendar\.preferences\.v1|schedule\.reminded\.date)\b/.test(body)) {
          errors.push('calendar core keys must remain in canonical runtime: ' + from);
        }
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
  const pageModes = new Map();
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
          if (target !== null) {
            pageScripts.push(target);
            pageModes.set(target, [...(pageModes.get(target) || []), scriptMode(attrs)]);
          }
        } catch { /* checkRef already reported the invalid encoding. */ }
      }
    }
    if (attrs.has('style')) checkCss(attrs.get('style'), from);
  }
  if (from === 'calendar.html' && !photoStoreConsumer) errors.push('calendar photo page must use canonical snowfallCalendarPhotoStore');
  if (from === 'calendar.html' && !photoStoreCalls) errors.push('calendar photo page must call canonical readRaw, validBlob, save and clear');
  if (from !== 'calendar.html' && from !== 'index.html' && pageScripts.includes(calendarPhotoStore)) errors.push('calendar photo store loaded outside registered entrypoints: ' + from);
  if (photoPages.has(from) && photoScriptCount !== 1) errors.push('photo widget must have exactly one executable script in ' + from);
  if (new Set(pageScripts).size !== pageScripts.length) errors.push('duplicate script reference in ' + from);
  scriptsByPage.set(from, pageScripts);
  scriptModesByPage.set(from, pageModes);
  if (from === 'index.html') shellScripts = pageScripts;
}
for (const page of calendarPages) {
  if (!paths.has(page) || (scriptsByPage.get(page) || []).filter(script => script === calendarRuntime).length !== 1) {
    errors.push('calendar page must load canonical runtime exactly once: ' + page);
  }
}
for (const page of calendarPages) requireScriptMode(page, calendarRuntime, 'sync');
requireScriptMode('calendar.html',calendarPhotoStore,'sync');
requireScriptMode('index.html',calendarPhotoStore,'defer');
if((scriptsByPage.get('calendar-snow.html')||[]).includes(calendarPhotoStore)) errors.push('snow calendar must not load photo store');
const photoShell=scriptsByPage.get('index.html')||[];
if(photoShell.indexOf(calendarPhotoStore)<0||photoShell.indexOf('settings.js')<=photoShell.indexOf(calendarPhotoStore)) errors.push('script order in index.html must be '+calendarPhotoStore+' -> settings.js');
if (!paths.has('settings.js') || !hasPhotoStoreCalls(textOf('settings.js'), [...photoStoreMethods, 'restoreRawForRollback'])) errors.push('settings.js must use canonical snowfallCalendarPhotoStore normal operations and privileged rollback');
if(!paths.has(calendarPhotoStore)||!textOf(calendarPhotoStore).includes('snowfall-calendar-photo-v1')||!/\bwindow\s*\.\s*snowfallCalendarPhotoStore\s*=\s*Object\s*\.\s*freeze\s*\(/.test(textOf(calendarPhotoStore))) errors.push('missing frozen canonical snowfallCalendarPhotoStore');
for (const [page,consumer,mode] of [...calendarPages.map(page=>[page,calendarRuntime,'sync']),['index.html','settings.js','defer']]) {
  const scripts=scriptsByPage.get(page)||[];
  requireScriptMode(page,calendarContract,mode);
  if(scripts.indexOf(calendarContract)<0||scripts.indexOf(consumer)<=scripts.indexOf(calendarContract)){
    errors.push('script order in '+page+' must be '+calendarContract+' -> '+consumer);
  }
  if(!paths.has(consumer)||!/\bsnowfallCalendarRecord\b/.test(textOf(consumer))){
    errors.push(consumer+' must use canonical snowfallCalendarRecord');
  }
}
// Verify the established runtime binding and validation call sites, rather
// than just a mention of the global. Browser contracts cover behavior.
const runtimeSource = paths.has(calendarRuntime) ? textOf(calendarRuntime) : '';
const runtimeBinding = runtimeSource.match(/\bconst\s*\{([^{}]+)\}\s*=\s*window\s*\.\s*snowfallCalendarRecord\b/);
const runtimeNames = (runtimeBinding?.[1] || '').split(',').map(name => name.trim());
if (!['validEvents','validPrefs','validReminder'].every(name => runtimeNames.includes(name)) ||
    !/\breadData\s*\(\s*EVENT_KEY\s*,\s*validEvents\s*,/.test(runtimeSource) ||
    !/\breadData\s*\(\s*PREF_KEY\s*,\s*validPrefs\s*,/.test(runtimeSource) ||
    !/\bvalidReminder\s*\(/.test(runtimeSource)) {
  errors.push('calendar runtime must bind and use canonical event, preference and reminder validators');
}
const calendarBackupSource = paths.has('settings.js') ? textOf('settings.js') : '';
for (const [key, method] of [
  ['schedule.calendar.v1', 'validEvents'],
  ['schedule.calendar.preferences.v1', 'validPrefs'],
  ['schedule.reminded.date', 'validReminder']
]) {
  const literalKey = key.replaceAll('.', '\\.');
  const branch = new RegExp("\\bif\\s*\\(\\s*k\\s*===\\s*(['\"])" + literalKey + "\\1\\s*\\)\\s*return\\s+Boolean\\s*\\(\\s*window\\s*\\.\\s*snowfallCalendarRecord\\s*(?:\\?\\.|\\.)\\s*" + method + "\\s*\\(");
  if (!branch.test(calendarBackupSource)) errors.push('calendar backup preflight must delegate ' + key + ' to ' + method);
}
if(!paths.has(calendarContract)||!/\bwindow\s*\.\s*snowfallCalendarRecord\s*=\s*Object\s*\.\s*freeze\s*\(/.test(textOf(calendarContract))){
  errors.push('missing frozen canonical snowfallCalendarRecord');
}
for (const page of photoPages.keys()) {
  if (!paths.has(page)) errors.push('missing photo widget entrypoint: ' + page);
  requireScriptMode(page, photoRuntime, 'sync');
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

for (const file of files.filter(p => /\.(?:js|mjs|cjs)$/i.test(p))) {
  checkSourceContracts(readFileSync(file, 'utf8'), relativePath(file));
}
for (const [key, owner] of owners) {
  const declaration = key === timetableKey ? timetableContract : owner;
  if (!paths.has(owner) || !paths.has(declaration) || !textOf(declaration).includes(key)) errors.push('missing storage owner contract: ' + key + ' in ' + owner);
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
  ['desktop-widgets.js', 'desktop.js'], ['widgets-ins.js', 'desktop.js'],
  ['schedule-widget.js', 'desktop.js'], ['theme.js', 'theme-parts.js'],
  ['theme-parts.js', 'theme-preview.js'], ['settings.js', 'theme-preview.js'],
  ...consumers.map(consumer => ['comm-read-contract.js', consumer])
]) {
  if (!ordered(before, after)) errors.push('script order must be ' + before + ' -> ' + after);
  requireScriptMode('index.html', before, 'defer');
  requireScriptMode('index.html', after, 'defer');
}
// The timetable contract is shared by the owner, read-only widget and backup
// preflight. Keep this a narrow source check; browser tests exercise behavior.
for(const [page,consumers] of [
  ['index.html',['settings.js','schedule-widget.js']],
  ['schedule.html',['schedule.js']]
]){
  const scripts=scriptsByPage.get(page)||[];
  requireScriptMode(page,timetableContract,'defer');
  for(const consumer of consumers){
    requireScriptMode(page,consumer,'defer');
    if(scripts.indexOf(timetableContract)<0||scripts.indexOf(consumer)<=scripts.indexOf(timetableContract)){
      errors.push('script order in '+page+' must be '+timetableContract+' -> '+consumer);
    }
    if(!paths.has(consumer)||!/\bsnowfallTimetableRecord\b/.test(textOf(consumer))){
      errors.push(consumer+' must use the canonical snowfallTimetableRecord contract');
    }
  }
}
const previewSource = paths.has('theme-preview.js') ? textOf('theme-preview.js') : '';
if (!/\bwindow\s*\.\s*snowStatusBar\s*(?:\?\.|\.)\s*isShown\s*\(/.test(previewSource) || previewSource.includes('snowfall-statusbar-v1') ||
    !/\bwindow\s*\.\s*snowStatusBar\s*=\s*Object\s*\.\s*freeze\s*\(\s*\{\s*isShown\s*:/.test(paths.has('settings.js') ? textOf('settings.js') : '')) {
  errors.push('theme-preview.js must use the settings-owned snowStatusBar read contract');
}
const appSource = paths.has('app.js') ? textOf('app.js') : '';
const settingsSource = paths.has('settings.js') ? textOf('settings.js') : '';
if (!/\bsnowfallApiConfig\b/.test(appSource) || !/\brestoreRaw\b/.test(appSource) ||
    !/\brestoreRawForRollback\b/.test(appSource) || !/\brestoreRawForRollback\b/.test(settingsSource)) {
  errors.push('main API owner apply/rollback contract is missing');
}
report('Selected literal storage ownership (external JS and executable inline scripts), communications consumer and load-order contracts checked');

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
