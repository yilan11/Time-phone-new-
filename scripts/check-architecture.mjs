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
  ['snowfall-reply-mode-v1', 'modules/reply-stream/index.js'],
  [timetableKey, 'schedule.js'],
  ...['schedule.calendar.v1','schedule.calendar.preferences.v1','schedule.reminded.date'].map(key => [key, calendarRuntime]),
  ...['pwImg1','pwImg2','pwName1','pwName2','plImg1','plImg2','plTxt','dcImg1','dcImg2'].map(key => [key, photoRuntime])
]);
// Selected literal API references and current call shapes; not an AST, scope or
// data-flow analysis. Keep unrelated APIs (e.g. main API rollback) independent.
const calendarRecordConsumers = new Set([calendarContract, calendarRuntime, 'settings.js']);
const calendarPhotoConsumers = new Set([calendarPhotoStore, 'calendar.html', 'settings.js']);
const photoUICalls = ["readRaw", "validBlob", "save", "clear"];
const photoBackupCalls = [...photoUICalls, "restoreRawForRollback"];
// Limited lexical token scan for the registered shapes below. Comments and text
// literals cannot act as code tokens; this is not a JS parser or scope analysis.
function calendarTokens(source) {
  let pos=0;
  const quoted=/^(?:"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*')/;
  const regexLiteral=/^\/(?:\\[^\r\n]|\[(?:\\[^\r\n]|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*/i;
  const regexPrefix=new Set(['(', '[', '{', '=', ',', ':', ';', '!', '~', '?', '=>', 'return', 'throw', 'case', 'delete', 'void', 'typeof', 'yield', 'await', '&&', '||', '??', '==', '===', '!=', '!==', '+', '-', '*', '%', '&', '|', '^', '<', '>', '<=', '>=']);
  const control=new Set(['if','while','for','with','switch','catch']);
  function scan(interpolation=false) {
    const out=[],parens=[];
    let braces=0,afterControl=false;
    while(pos<source.length) {
      const ch=source[pos], next=source[pos+1];
      if(/\s/.test(ch)){pos++;continue}
      if(ch==='/'&&next==='/'){while(pos<source.length&&!/[\r\n]/.test(source[pos]))pos++;continue}
      if(ch==='/'&&next==='*'){const end=source.indexOf('*/',pos+2);pos=end<0?source.length:end+2;continue}
      if(interpolation&&ch==='}'&&braces===0){pos++;return out}
      const rest=source.slice(pos),prev=out.at(-1);
      if(ch==="'"||ch==='"'){
        const m=rest.match(quoted);
        if(!m){pos++;out.push('<opaque>');continue}
        // Only unescaped literal strings can match an exact property/key.
        out.push(m[0].includes('\\')?'<opaque>':'string:'+m[0].slice(1,-1));
        pos+=m[0].length;afterControl=false;continue;
      }
      if(ch==='`'){
        pos++;out.push('<template>');
        while(pos<source.length){
          if(source[pos]==='\\'){pos+=2;continue}
          if(source[pos]==='`'){pos++;break}
          if(source[pos]==='$'&&source[pos+1]==='{'){pos+=2;out.push('<interpolation>',...scan(true),'</interpolation>');continue}
          pos++;
        }
        out.push('</template>');afterControl=false;continue;
      }
      // The slash heuristic is deliberately limited to ordinary expression starts
      // and control-condition closes, not a general JavaScript parser.
      if(ch==='/'&&(prev===undefined||regexPrefix.has(prev)||afterControl)){
        const m=rest.match(regexLiteral);
        if(m){pos+=m[0].length;out.push('<regex>');afterControl=false;continue}
      }
      const m=rest.match(/^(?:[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|\?\.|===|!==|=>|==|!=|<=|>=|\+\+|--|&&|\|\||\?\?|\.\.\.)/);
      const token=m?m[0]:ch;
      pos+=token.length;
      if(token==='(')parens.push(control.has(prev));
      afterControl=token===')'&&Boolean(parens.pop());
      if(token==='{')braces++;
      if(token==='}')braces--;
      out.push(token);
    }
    return out;
  }
  return scan();
}
function matchesAt(tokens, i, pattern) {
  return pattern.every((part,j)=>tokens[i+j]===part);
}
function rootAt(tokens,i) {
  return tokens[i-1]!=='.'&&tokens[i-1]!=='?.';
}
function memberAt(tokens,i) {
  if(tokens[i]==='.'||tokens[i]==='?.'){
    if(tokens[i+1]!=='[')return {name:tokens[i+1],end:i+2};
    i++;
  }
  if(tokens[i]==='['&&tokens[i+1]?.startsWith('string:')&&tokens[i+2]===']')return {name:tokens[i+1].slice(7),end:i+3};
  return null;
}
function globalAt(tokens,i,name) {
  if(!rootAt(tokens,i)||!['window','globalThis'].includes(tokens[i]))return null;
  const member=memberAt(tokens,i+1);
  return member?.name===name?member.end:null;
}
function hasGlobal(tokens,name) {
  return tokens.some((_,i)=>globalAt(tokens,i,name)!==null);
}
function photoReceivers(tokens) {
  const name='snowfallCalendarPhotoStore',aliases=new Set();
  for(let i=0;i<tokens.length;i++){
    if(tokens[i]!=='const'||! /^[A-Za-z_$][\w$]*$/.test(tokens[i+1]||'')||tokens[i+2]!=='=')continue;
    const end=globalAt(tokens,i+3,name);
    if(end!==null&&[';',','].includes(tokens[end]))aliases.add(tokens[i+1]);
  }
  const members=[];
  for(let i=0;i<tokens.length;i++){
    const end=globalAt(tokens,i,name)??(rootAt(tokens,i)&&aliases.has(tokens[i])?i+1:null);
    if(end===null)continue;
    const member=memberAt(tokens,end);
    if(member)members.push(member);
  }
  return members;
}
function hasPhotoStoreCalls(tokens, expected) {
  const members=photoReceivers(tokens);
  return expected.every(name => members.some(({ name: method, end }) => {
    if (name !== method || tokens[end] !== '(') return false;
    if (name === 'readRaw' || name === 'clear') return tokens[end + 1] === ')';
    const arg = tokens[end + 1];
    return tokens[end + 2] === ')' && /^[a-zA-Z_$][\w$]*$/.test(arg)
      && !['null', 'undefined', 'true', 'false', 'NaN', 'Infinity'].includes(arg);
  }));
}
function hasRootShape(tokens,shape) {
  return tokens.some((_,i)=>rootAt(tokens,i)&&matchesAt(tokens,i,shape));
}
function runtimeValidationSites(tokens) {
  const binding=tokens.some((token,i)=>{
    if(token!=='const'||tokens[i+1]!=='{')return false;
    const close=tokens.indexOf('}',i+2);
    if(close<0||tokens[close+1]!=='='||globalAt(tokens,close+2,'snowfallCalendarRecord')===null)return false;
    const names=tokens.slice(i+2,close);
    return ['validEvents','validPrefs','validReminder'].every(name=>names.includes(name));
  });
  return binding&&hasRootShape(tokens,['readData','(','EVENT_KEY',',','validEvents',','])&&
    hasRootShape(tokens,['readData','(','PREF_KEY',',','validPrefs',','])&&
    hasRootShape(tokens,['const','value','=','await','window','.','rain','?.','storage','?.','get','?.','(','REMIND_KEY',')',';','if','(','value','!=','null',')','{','if','(','!','validReminder','(','value',')',')'])&&
    hasRootShape(tokens,['const','raw','=','localStorage','.','getItem','(','REMIND_KEY',')',';','if','(','raw','!==','null',')','{','if','(','!','validReminder','(','raw',')',')']);
}
function backupValidationSite(tokens,key,method,arg,provider='snowfallCalendarRecord') {
  const prefix=['if','(','k','===','string:'+key,')','return','Boolean','('];
  return tokens.some((_,i)=>{
    if(!matchesAt(tokens,i,prefix))return false;
    const end=globalAt(tokens,i+prefix.length,provider);
    if(end===null)return false;
    const member=memberAt(tokens,end);
    return member?.name===method&&matchesAt(tokens,member.end,['(',...(Array.isArray(arg)?arg:[arg]),')',')',';']);
  });
}
// The shell and CI consume the same non-executable JSON registration list.
const appRegistry = new Set();
const shellHTML = textOf('index.html').replace(/<!--[\s\S]*?-->/g, '');
const registries = [...shellHTML.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
  .filter(match => attributes(match[1]).get('id') === 'publicAppRecords');
try {
  if (registries.length !== 1 || attributes(registries[0][1]).get('type') !== 'application/json') {
    throw Error('expected one application/json registry');
  }
  const entries = JSON.parse(registries[0][2]);
  if (!Array.isArray(entries)) throw Error('expected key and validator pairs');
  for (const [key, validator] of entries) {
    if (!/^snowfall-app-[a-z0-9]+(?:-[a-z0-9]+)*-v[1-9]\d*$/.test(key) || appRegistry.has(key)
        || typeof validator !== 'string' || !validator) throw Error('invalid or duplicate app key: '+key);
    appRegistry.add(key);
  }
} catch (error) {
  errors.push('invalid publicAppRecords registry: '+error.message);
}
const inventoryPath='docs/architecture/STORAGE_SCHEMA_INVENTORY.md';
const inventory=paths.has(inventoryPath) ? textOf(inventoryPath) : '';
for (const key of appRegistry) {
  if (!inventory.includes('`'+key+'`')) errors.push('missing app storage inventory: '+key);
}
const smokePath='tests/browser/shell-smoke.spec.js';
const smokeTokens=calendarTokens(paths.has(smokePath) ? textOf(smokePath) : '');
function checkAppFrame(value) {
  let target;
  try { target=localTarget(value,'index.html'); } catch { return; }
  if (!target?.startsWith('apps/') || !target.endsWith('.html')) return;
  if (!/[?&]v=[^&#]+/.test(value.split('#')[0])) errors.push('missing iframe version: '+target);
  if (!smokeTokens.some((_,i)=>matchesAt(smokeTokens,i,['path',':','string:/'+target]))) errors.push('missing standalone smoke page: '+target);
}
function checkSourceContracts(source, from) {
  if (/^(?:tests|scripts|vendor|mcp-proxy)\//.test(from)) return;
  const tokens = calendarTokens(source);
  for (const token of new Set(tokens)) {
    if (!/^string:snowfall-app-/i.test(token)) continue;
    const key=token.slice(7);
    if (!appRegistry.has(key)) errors.push('unregistered app backup key: '+key+' in '+from);
    if (!inventory.includes('`'+key+'`')) errors.push('missing app storage inventory: '+key);
  }
  if (!calendarRecordConsumers.has(from) && hasGlobal(tokens,'snowfallCalendarRecord')) {
    errors.push('calendar record API reference outside registered consumers: ' + from);
  }
  if (!calendarPhotoConsumers.has(from) && hasGlobal(tokens,'snowfallCalendarPhotoStore')) {
    errors.push('calendar photo API reference outside registered consumers: ' + from);
  }
  if (from === 'calendar.html' && photoReceivers(tokens).some(member=>member.name==='restoreRawForRollback')) {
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
        if (from === 'calendar.html' && hasGlobal(calendarTokens(body),'snowfallCalendarPhotoStore')) {
          photoStoreConsumer = true;
          if (hasPhotoStoreCalls(calendarTokens(body), photoUICalls)) photoStoreCalls = true;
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
      if (from==='index.html' && tag==='iframe' && name==='src') checkAppFrame(value);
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
if (!paths.has('settings.js') || !hasPhotoStoreCalls(calendarTokens(textOf('settings.js')), photoBackupCalls)) errors.push('settings.js must use canonical snowfallCalendarPhotoStore normal operations and privileged rollback');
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
if (!runtimeValidationSites(calendarTokens(runtimeSource))) {
  errors.push('calendar runtime must bind and use canonical event, preference and reminder validators');
}
const calendarBackupTokens = paths.has('settings.js') ? calendarTokens(textOf('settings.js')) : [];
for (const [key, method, arg] of [["schedule.calendar.v1","validEvents","v"],["schedule.calendar.preferences.v1","validPrefs","v"],["schedule.reminded.date","validReminder","raw"]]) {
  if (!backupValidationSite(calendarBackupTokens,key,method,arg)) errors.push('calendar backup preflight must delegate ' + key + ' to ' + method);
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
  ['modules/reply-stream/wire.js', 'modules/reply-jobs/index.js'],
  ['modules/reply-jobs/index.js', 'modules/reply-stream/index.js'],
  ['modules/reply-stream/index.js', 'app.js'],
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
// The existing theme owner is initialized before the load-event backup UI runs.
 // Check the actual registered literal call shape, not the mere API name.
 if(!backupValidationSite(calendarBackupTokens,'little-phone-beauty-v1','validRecord','v','snowfallTheme')){
   errors.push('theme backup preflight must delegate little-phone-beauty-v1 to snowfallTheme.validRecord');
 }
 for(const key of ["snowfall-theme-sets-v1","snowfall-desktop-parts-v1","snowfall-comm-parts-v1","snowfall-encounter-parts-v1"]){
   if(!backupValidationSite(calendarBackupTokens,key,'validRecord',['k',',','v'],'snowThemeParts')){
     errors.push('theme parts backup preflight must delegate '+key+' to snowThemeParts.validRecord');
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
