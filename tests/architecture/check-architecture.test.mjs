import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../scripts/check-architecture.mjs', import.meta.url));
const registry = '<script type="application/json" id="publicAppRecords">[["snowfall-app-timetable-v1","timetable"]]</script>';
const shell = scripts => registry + scripts.map(name => '<script defer src="' + name + '?v=2"></script>').join('\n');
const replyScripts = ['modules/reply-stream/wire.js', 'modules/reply-jobs/index.js', 'modules/reply-stream/index.js'];
const order = [...replyScripts, 'comm-idb.js', 'app.js', 'comm-read-contract.js', 'worldbook.js', 'memory.js', 'wardrobe.js', 'apps/schedule/record.js', 'apps/calendar/record.js', 'apps/calendar/photo-store.js', 'settings.js', 'schedule-widget.js', 'desktop-widgets.js', 'widgets-ins.js', 'desktop.js', 'theme.js', 'theme-parts.js', 'theme-preview.js'];
// These fixtures isolate false positives from false negatives. The source-token
// checks intentionally do not claim full scope or execution analysis.
const validCalendarSettings = "const calendarPhotoStore=window.snowfallCalendarPhotoStore; calendarPhotoStore.readRaw(); calendarPhotoStore.validBlob(photo); calendarPhotoStore.save(photoBlob); calendarPhotoStore.clear(); calendarPhotoStore.restoreRawForRollback(photoBefore); function validBackup(k,v,raw){if(k===\"snowfall-theme-sets-v1\")return Boolean(window.snowThemeParts?.validRecord(k,v));if(k===\"snowfall-desktop-parts-v1\")return Boolean(window.snowThemeParts?.validRecord(k,v));if(k===\"snowfall-comm-parts-v1\")return Boolean(window.snowThemeParts?.validRecord(k,v));if(k===\"snowfall-encounter-parts-v1\")return Boolean(window.snowThemeParts?.validRecord(k,v));if(k===\"little-phone-beauty-v1\")return Boolean(window.snowfallTheme?.validRecord(v));if(k===\"schedule.calendar.v1\")return Boolean(window.snowfallCalendarRecord?.validEvents(v));if(k===\"schedule.calendar.preferences.v1\")return Boolean(window.snowfallCalendarRecord?.validPrefs(v));if(k===\"schedule.reminded.date\")return Boolean(window.snowfallCalendarRecord?.validReminder(raw));} window.snowfallApiConfig.restoreRawForRollback(null); window.snowfallTimetableRecord.validRecord({}); const STATUS_KEY=\"snowfall-statusbar-v1\"; window.snowStatusBar=Object.freeze({isShown:()=>true});";
const validCalendarRuntime = "const {validEvents,validPrefs,validReminder}=window.snowfallCalendarRecord; const EVENT_KEY=\"schedule.calendar.v1\", PREF_KEY=\"schedule.calendar.preferences.v1\", REMIND_KEY=\"schedule.reminded.date\"; readData(EVENT_KEY,validEvents,[]); readData(PREF_KEY,validPrefs,{}); async function reminders(){const value=await window.rain?.storage?.get?.(REMIND_KEY);if(value!=null){if(!validReminder(value)){} } const raw=localStorage.getItem(REMIND_KEY);if(raw!==null){if(!validReminder(raw)){} } }";
const validCalendarPhotoPage = "<script src=\"apps/calendar/record.js\"></script><script src=\"apps/calendar/runtime.js\"></script><script src=\"apps/calendar/photo-store.js\"></script><script>const photoStore=window.snowfallCalendarPhotoStore; photoStore.readRaw(); photoStore.validBlob(b); photoStore.save(blob); photoStore.clear();</script>";

function runFixture(changes = {}) {
  const root = mkdtempSync(join(tmpdir(), 'phone-architecture-'));
  const files = {
    'index.html': shell(order) + '<iframe src="pages/tool.html"></iframe>',
    'pages/tool.html': '<link rel="stylesheet" href="../styles.css"><div style="background:url(../asset.svg)"></div><script>const value = 1;</script>',
    'styles.css': '/* url(missing.svg) */ @import "nested.css"; .x { background: url(asset.svg); }',
    'nested.css': '', 'asset.svg': '<svg/>',
    [replyScripts[0]]: '', [replyScripts[1]]: '',
    [replyScripts[2]]: 'const MODE_KEY = "snowfall-reply-mode-v1";',
    'app.js': 'const API_CONFIG_KEY="little-phone-api-v1"; window.snowfallApiConfig={restoreRaw(){},restoreRawForRollback(){}};',
    'settings.js': validCalendarSettings,
    'docs/architecture/STORAGE_SCHEMA_INVENTORY.md':'`snowfall-app-timetable-v1`',
    'apps/schedule/record.js': 'window.snowfallTimetableRecord={key:"snowfall-app-timetable-v1"};',
    'schedule.html': shell(['apps/schedule/record.js','schedule.js']),
    'schedule.js': 'const KEY=window.snowfallTimetableRecord.key;',
    'schedule-widget.js': 'window.snowfallTimetableRecord.validRecord({});',
    'desktop.js': 'const KEY="snowfall-desktop-layout-v4";',
    'theme.js': 'const KEY="little-phone-beauty-v1"; window.snowfallTheme={validRecord:()=>true};',
    'desktop-widgets.js':'', 'widgets-ins.js':'', 'theme-parts.js':'',
    'theme-preview.js':'window.snowStatusBar.isShown();',
    'comm-idb.js': '', 'comm-read-contract.js': '',
    'worldbook.js': 'window.snowfallCommRead.contacts();',
    'memory.js': 'window.snowfallCommRead.contacts();',
    'wardrobe.js': 'window.snowfallCommRead.contacts();',
    'widgets/pw.html': '<script src="photo-widget-runtime.js?v=1" data-photo-widget="pw"></script>',
    'widgets/pl.html': '<script src="photo-widget-runtime.js?v=1" data-photo-widget="pl"></script>',
    'widgets/dc.html': '<script src="photo-widget-runtime.js?v=1" data-photo-widget="dc"></script>',
    'widgets/photo-widget-runtime.js': 'const keys=["pwImg1","pwImg2","pwName1","pwName2","plImg1","plImg2","plTxt","dcImg1","dcImg2"];',
    'calendar.html': validCalendarPhotoPage,
    'apps/calendar/photo-store.js': 'const DB="snowfall-calendar-photo-v1"; window.snowfallCalendarPhotoStore=Object.freeze({readRaw:()=>null,validBlob:()=>true,save(){},clear(){},restoreRawForRollback(){}});',
    'calendar-snow.html': '<script src="apps/calendar/record.js"></script><script src="apps/calendar/runtime.js"></script>',
    'apps/calendar/record.js': 'window.snowfallCalendarRecord=Object.freeze({validEvents:()=>true,validPrefs:()=>true,validReminder:()=>true});',
    'apps/calendar/runtime.js': validCalendarRuntime,
    ...changes
  };
  try {
    for (const [path, content] of Object.entries(files)) {
      if (content === null) continue;
      const target = join(root, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
    mkdirSync(join(root, 'scripts'));
    const target = join(root, 'scripts/check-architecture.mjs');
    copyFileSync(checker, target);
    const result = spawnSync(process.execPath, [target], { encoding: 'utf8' });
    assert.ifError(result.error);
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
test('registry rejects duplicates and photo checks allow local renames', () => {
  const good = runFixture({'settings.js':validCalendarSettings.replace('validBlob(photo)', 'validBlob(image)')});
  assert.equal(good.status, 0, good.output);
  const bad = runFixture({'index.html':shell(order).replace(']]', '],["snowfall-app-timetable-v1","notes"]]')});
  assert.equal(bad.status, 1);
  assert.match(bad.output, /duplicate app key/);
});

test('app keys require actual registry and inventory entries, including inline scripts',()=>{
  const key='snowfall-app-weather-v1';
  const r=runFixture({'apps/weather/index.html':"<script>const k='"+key+"'</script>",'weather.js':"localStorage.setItem('snowfall-app-unit','c')",'settings.js':validCalendarSettings+"// '"+key+"'"});
  assert.equal(r.status,1);
  assert.match(r.output,/unregistered app backup key: snowfall-app-weather-v1/);
  assert.match(r.output,/unregistered app backup key: snowfall-app-unit/);
  assert.match(r.output,/missing app storage inventory: snowfall-app-weather-v1/);
});

test('standalone shell iframe needs cache version and smoke registration',()=>{
  const page='apps/weather/index.html';
  const fixture={ [page]:'<main></main>', 'index.html':shell(order)+'<iframe src="'+page+'"></iframe>' };
  const bad=runFixture(fixture);
  assert.equal(bad.status,1);
  assert.match(bad.output,/missing iframe version/);
  assert.match(bad.output,/missing standalone smoke page/);
  const good=runFixture({...fixture,'index.html':shell(order)+'<iframe src="'+page+'?v=1"></iframe>',
    'tests/browser/shell-smoke.spec.js':"const standalonePages=[{path:'/apps/weather/index.html'}]"});
  assert.equal(good.status,0,good.output);
});

test('valid nested references and established owner contracts pass', () => {
  const r = runFixture();
  assert.equal(r.status, 0, r.output);
});
test('missing iframe, CSS import, inline style and invalid inline JS fail', () => {
  const r = runFixture({
    'index.html': shell(order) + '<iframe src="missing.html"></iframe>',
    'pages/tool.html': '<div style="background:url(../missing.svg)"></div><script>const = 1;</script>',
    'styles.css': '@import "missing.css";'
  });
  assert.equal(r.status, 1, r.output);
  for (const message of ['HTML iframe src reference missing', 'CSS @import reference missing', 'CSS url() reference missing', 'inline JS syntax error']) {
    assert.ok(r.output.includes(message), r.output);
  }
});
test('literal cross-owner writes, raw comm consumers and wrong load order fail', () => {
  const r = runFixture({
    'index.html': shell(['app.js', 'comm-idb.js', 'worldbook.js', 'comm-read-contract.js', 'memory.js', 'wardrobe.js']) + '<script src="app.js?v=3"></script>',
    'worldbook.js': 'window.comm.contacts;',
    'other.js': 'localStorage.setItem("snowfall-desktop-layout-v4", "{}"); localStorage.removeItem("little-phone-api-v1");'
  });
  assert.equal(r.status, 1, r.output);
  for (const message of ['storage owner violation', 'little-phone-api-v1 belongs to app.js', 'read-only snowfallCommRead', 'script order must be comm-idb.js -> app.js', 'duplicate script reference']) {
    assert.ok(r.output.includes(message), r.output);
  }
});
test('existing duplicate and missing image rules remain active', () => {
  const r = runFixture({ 'a.png': 'same bytes', 'b.png': 'same bytes', 'other.js': 'const image = "missing.png";' });
  assert.equal(r.status, 1, r.output);
  assert.ok(r.output.includes('byte-identical images'), r.output);
  assert.ok(r.output.includes('image reference missing'), r.output);
});

test('timetable literal write ownership, canonical consumers and both entrypoint orders are enforced',()=>{
  const r=runFixture({
    'index.html':shell(order.filter(p=>p!=='apps/schedule/record.js').concat('apps/schedule/record.js')),
    'schedule.html':shell(['schedule.js','apps/schedule/record.js']),
    'schedule-widget.js':'localStorage.setItem("snowfall-app-timetable-v1","{}");'
  });
  assert.equal(r.status,1,r.output);
  for(const message of ['snowfall-app-timetable-v1 belongs to schedule.js','script order in index.html must be apps/schedule/record.js -> settings.js','script order in index.html must be apps/schedule/record.js -> schedule-widget.js','script order in schedule.html must be apps/schedule/record.js -> schedule.js','schedule-widget.js must use the canonical snowfallTimetableRecord contract']){
    assert.ok(r.output.includes(message),r.output);
  }
});

test('retired widget-fit override layer cannot be reintroduced',()=>{
  const r=runFixture({'widget-fit.css':'.snow-num{font-size:1px}'});
  assert.equal(r.status,1,r.output);
  assert.ok(r.output.includes('retired widget-fit.css must not return'),r.output);
});

test('photo widget runtime is canonical and page-local writes have a single owner',()=>{
  const r=runFixture({
    'widgets/pw.html':'<script src="photo-widget-runtime.js" data-photo-widget="pl"></script><script>const duplicate=1;</script>',
    'widgets/pl.html':'<div>missing runtime</div>',
    'widgets/dc.html':null,
    'other.js':'localStorage.setItem("pwImg1","x"); localStorage.removeItem("plTxt");'
  });
  assert.equal(r.status,1,r.output);
  for(const message of ['photo widget must use its canonical runtime and page variant in widgets/pw.html','photo widget must have exactly one executable script in widgets/pw.html','photo widget must have exactly one executable script in widgets/pl.html','missing photo widget entrypoint: widgets/dc.html','pwImg1 belongs to widgets/photo-widget-runtime.js','plTxt belongs to widgets/photo-widget-runtime.js']){
    assert.ok(r.output.includes(message),r.output);
  }
});

test('inline executable scripts cannot bypass existing literal storage ownership', () => {
  const r = runFixture({
    'pages/tool.html': '<script>localStorage.setItem("pwImg1","x");</script><script type="module">localStorage.removeItem("snowfall-app-timetable-v1");</script>',
    'index.html': shell(order) + '<script>localStorage.setItem("little-phone-api-v1","{}");</script>'
  });
  assert.equal(r.status, 1, r.output);
  for (const message of [
    'storage owner violation in pages/tool.html: pwImg1 belongs to widgets/photo-widget-runtime.js',
    'storage owner violation in pages/tool.html: snowfall-app-timetable-v1 belongs to schedule.js',
    'storage owner violation in index.html: little-phone-api-v1 belongs to app.js'
  ]) assert.ok(r.output.includes(message), r.output);
});

test('inline reads and inert script data remain allowed; external owner writes still pass', () => {
  const r = runFixture({
    'pages/tool.html': `<script>localStorage.getItem("pwImg1");</script><script type="application/json">"localStorage.removeItem('pwImg1')"</script>`,
    'desktop.js': 'localStorage.setItem("snowfall-desktop-layout-v4","{}");'
  });
  assert.equal(r.status, 0, r.output);
});

test('calendar variants use the canonical runtime and cannot restore an inline core',()=>{
  const r=runFixture({
    'calendar.html':'<script src="apps/calendar/runtime.js"></script><script>const EVENT_KEY="schedule.calendar.v1";</script>',
    'calendar-snow.html':'<div>missing core</div>',
    'other.js':'localStorage.removeItem("schedule.reminded.date");'
  });
  assert.equal(r.status,1,r.output);
  for(const message of ['calendar core keys must remain in canonical runtime: calendar.html','calendar page must load canonical runtime exactly once: calendar-snow.html','schedule.reminded.date belongs to apps/calendar/runtime.js']) assert.ok(r.output.includes(message),r.output);
});

test('desktop factories and theme preview load in owner order; statusbar reads use settings contract',()=>{
  const r=runFixture({
    'index.html':shell(order.filter(p=>!['desktop-widgets.js','theme-parts.js'].includes(p)).concat('desktop-widgets.js','theme-parts.js')),
    'theme-preview.js':'localStorage.getItem("snowfall-statusbar-v1");',
    'other.js':'localStorage.setItem("snowfall-statusbar-v1","{}");'
  });
  assert.equal(r.status,1,r.output);
  for(const message of ['script order must be desktop-widgets.js -> desktop.js','script order must be theme-parts.js -> theme-preview.js','snowfall-statusbar-v1 belongs to settings.js','theme-preview.js must use the settings-owned snowStatusBar read contract']) assert.ok(r.output.includes(message),r.output);
});

test('correct tag order does not allow incompatible execution modes',()=>{
  const r=runFixture({
    'index.html':shell(order)
      .replace('<script defer src="desktop-widgets.js','<script defer async="false" src="desktop-widgets.js')
      .replace('<script defer src="desktop.js','<script src="desktop.js')
      .replace('<script defer src="theme-parts.js','<script defer type="module" src="theme-parts.js')
      .replace('<script defer src="theme-preview.js','<script defer nomodule src="theme-preview.js')
      .replace('<script defer src="settings.js','<script defer type="application/json" type="text/javascript" src="settings.js'),
    'schedule.html':shell(['apps/schedule/record.js','schedule.js']).replace('<script defer src="schedule.js','<script src="schedule.js'),
    'calendar.html':'<script defer src="apps/calendar/runtime.js"></script>',
    'widgets/pl.html':'<script async src="photo-widget-runtime.js" data-photo-widget="pl"></script>'
  });
  assert.equal(r.status,1,r.output);
  for(const [page,mode,script] of [
    ['index.html','defer','desktop-widgets.js'],['index.html','defer','desktop.js'],
    ['index.html','defer','theme-parts.js'],['index.html','defer','theme-preview.js'],
    ['index.html','defer','settings.js'],['schedule.html','defer','schedule.js'],
    ['calendar.html','sync','apps/calendar/runtime.js'],['widgets/pl.html','sync','widgets/photo-widget-runtime.js']
  ]) assert.ok(r.output.includes('script execution mode in '+page+' must be classic '+mode+': '+script),r.output);
});

test('statusbar contract needs an actual method call and frozen owner declaration, not a name alone',()=>{
  const r=runFixture({
    'theme-preview.js':'const snowStatusBar=true;',
    'settings.js':'window.snowfallApiConfig.restoreRawForRollback(null); window.snowfallTimetableRecord.validRecord({}); const STATUS_KEY="snowfall-statusbar-v1"; window.snowStatusBar={isShown:()=>true};'
  });
  assert.equal(r.status,1,r.output);
  assert.ok(r.output.includes('theme-preview.js must use the settings-owned snowStatusBar read contract'),r.output);
});

test('calendar record contract must precede both runtime and backup preflight',()=>{
 const r=runFixture({
   'index.html':shell(order.filter(p=>p!=='apps/calendar/record.js').concat('apps/calendar/record.js')),
   'calendar.html':'<script src="apps/calendar/runtime.js"></script><script async src="apps/calendar/record.js"></script>',
   'apps/calendar/runtime.js':'const keys=["schedule.calendar.v1","schedule.calendar.preferences.v1","schedule.reminded.date"];'
 });
 assert.equal(r.status,1,r.output);
 for(const message of ['script order in index.html must be apps/calendar/record.js -> settings.js','script order in calendar.html must be apps/calendar/record.js -> apps/calendar/runtime.js','script execution mode in calendar.html must be classic sync: apps/calendar/record.js','apps/calendar/runtime.js must use canonical snowfallCalendarRecord'])assert.ok(r.output.includes(message),r.output);
});

test('calendar photo database has one owner and only intended entrypoint consumers',()=>{
 const r=runFixture({
   'index.html':shell(order.filter(p=>p!=='apps/calendar/photo-store.js').concat('apps/calendar/photo-store.js')),
   'calendar.html':'<script src="apps/calendar/record.js"></script><script src="apps/calendar/runtime.js"></script><script>window.snowfallCalendarPhotoStore.readRaw(); indexedDB.open("snowfall-calendar-photo-v1",1);</script><script src="apps/calendar/photo-store.js"></script>',
   'calendar-snow.html':'<script src="apps/calendar/record.js"></script><script src="apps/calendar/runtime.js"></script><script src="apps/calendar/photo-store.js"></script>',
   'other.js':'const DB="snowfall-calendar-photo-v1";'
 });
 assert.equal(r.status,1,r.output);
 for(const message of ['calendar photo owner must load before inline consumer','calendar photo database literal belongs to apps/calendar/photo-store.js: calendar.html','calendar photo database literal belongs to apps/calendar/photo-store.js: other.js','snow calendar must not load photo store','script order in index.html must be apps/calendar/photo-store.js -> settings.js'])assert.ok(r.output.includes(message),r.output);
});

test('calendar validator name mentions and swapped backup predicates do not satisfy call-shape guards',()=>{
 const r=runFixture({
   'apps/calendar/runtime.js':'const {validEvents,validPrefs,validReminder}=window.snowfallCalendarRecord; const keys=["schedule.calendar.v1","schedule.calendar.preferences.v1","schedule.reminded.date"];',
   'settings.js':'const calendarPhotoStore=window.snowfallCalendarPhotoStore; calendarPhotoStore.readRaw(); calendarPhotoStore.validBlob(photo); calendarPhotoStore.save(photoBlob); calendarPhotoStore.clear(); calendarPhotoStore.restoreRawForRollback(photoBefore); function check(k,v){if(k==="schedule.calendar.v1")return Boolean(window.snowfallCalendarRecord.validPrefs(v));if(k==="schedule.calendar.preferences.v1")return Boolean(window.snowfallCalendarRecord.validEvents(v));if(k==="schedule.reminded.date")return true;} window.snowfallApiConfig.restoreRawForRollback(null); window.snowfallTimetableRecord.validRecord({}); const STATUS_KEY="snowfall-statusbar-v1"; window.snowStatusBar=Object.freeze({isShown:()=>true});'
 });
 assert.equal(r.status,1,r.output);
 for(const message of ['calendar runtime must bind and use canonical event, preference and reminder validators','calendar backup preflight must delegate schedule.calendar.v1 to validEvents','calendar backup preflight must delegate schedule.calendar.preferences.v1 to validPrefs','calendar backup preflight must delegate schedule.reminded.date to validReminder']) assert.ok(r.output.includes(message),r.output);
});

test('calendar photo name-only references, raw rollback in UI and unregistered consumers fail',()=>{
 const r=runFixture({
   'calendar.html':'<script src="apps/calendar/record.js"></script><script src="apps/calendar/runtime.js"></script><script src="apps/calendar/photo-store.js"></script><script>const photoStore=window.snowfallCalendarPhotoStore; photoStore.restoreRawForRollback({present:false});</script>',
   'other.js':'window.snowfallCalendarPhotoStore.readRaw(); window.snowfallCalendarRecord.validEvents([]);',
   'pages/tool.html':'<script src="../apps/calendar/photo-store.js"></script><script>window.snowfallCalendarPhotoStore.clear();</script>'
 });
 assert.equal(r.status,1,r.output);
 for(const message of ['calendar photo page must call canonical readRaw, validBlob, save and clear','calendar photo UI must not reference privileged raw rollback: calendar.html','calendar photo API reference outside registered consumers: other.js','calendar record API reference outside registered consumers: other.js','calendar photo API reference outside registered consumers: pages/tool.html','calendar photo store loaded outside registered entrypoints: pages/tool.html']) assert.ok(r.output.includes(message),r.output);
});

test('calendar backup cannot replace photo owner operations with a name-only reference',()=>{
 const r=runFixture({
   'settings.js':'const calendarPhotoStore=window.snowfallCalendarPhotoStore; function check(k,v){if(k==="schedule.calendar.v1")return Boolean(window.snowfallCalendarRecord.validEvents(v));if(k==="schedule.calendar.preferences.v1")return Boolean(window.snowfallCalendarRecord.validPrefs(v));if(k==="schedule.reminded.date")return Boolean(window.snowfallCalendarRecord.validReminder(raw));} window.snowfallApiConfig.restoreRawForRollback(null); window.snowfallTimetableRecord.validRecord({}); const STATUS_KEY="snowfall-statusbar-v1"; window.snowStatusBar=Object.freeze({isShown:()=>true});'
 });
 assert.equal(r.status,1,r.output);
 assert.ok(r.output.includes('settings.js must use canonical snowfallCalendarPhotoStore normal operations and privileged rollback'),r.output);
});

test('unrelated owner rollback API and inert data are not calendar API consumers',()=>{
 const r=runFixture({
   'other.js':'window.snowfallApiConfig.restoreRawForRollback(null);',
   'pages/tool.html':'<script type="application/json">{"api":"snowfallCalendarPhotoStore","operation":"restoreRawForRollback"}</script>'
 });
 assert.equal(r.status,0,r.output);
});


test('calendar comments, strings, regex text and unrelated rollback receivers are allowed',()=>{
 const r=runFixture({
   'other.js':"// window.snowfallCalendarRecord\nconst label='window.snowfallCalendarPhotoStore'; const pattern=/window.snowfallCalendarPhotoStore/; const text="+String.fromCharCode(96)+"window.snowfallCalendarRecord"+String.fromCharCode(96)+";",
   'calendar.html':validCalendarPhotoPage.replace('photoStore.clear();','photoStore.clear(); const undo={restoreRawForRollback(){}}; undo.restoreRawForRollback(); const label="photoStore.restoreRawForRollback"; // photoStore.restoreRawForRollback({})\n')
 });
 assert.equal(r.status,0,r.output);
});

test('calendar literal bracket API access and aliased photo rollback remain restricted',()=>{
 const r=runFixture({
   'other.js':"window['snowfallCalendarPhotoStore'].clear(); globalThis['snowfallCalendarRecord'].validEvents([]);",
   'another.js':'const t='+String.fromCharCode(96)+'${window.snowfallCalendarPhotoStore.readRaw()}'+String.fromCharCode(96)+';',
   'calendar.html':validCalendarPhotoPage.replace('photoStore.clear();',"photoStore.clear(); photoStore['restoreRawForRollback']({present:false});")
 });
 assert.equal(r.status,1,r.output);
 for(const message of ['calendar photo API reference outside registered consumers: other.js','calendar record API reference outside registered consumers: other.js','calendar photo API reference outside registered consumers: another.js','calendar photo UI must not reference privileged raw rollback: calendar.html'])assert.ok(r.output.includes(message),r.output);
});

test('backup calendar preflight must validate the actual value for each key',()=>{
 const wrong=validCalendarSettings.replace('validEvents(v)','validEvents([])').replace('validPrefs(v)','validPrefs({})').replace('validReminder(raw)','validReminder("")');
 const r=runFixture({'settings.js':wrong});
 assert.equal(r.status,1,r.output);
 for(const message of ['calendar backup preflight must delegate schedule.calendar.v1 to validEvents','calendar backup preflight must delegate schedule.calendar.preferences.v1 to validPrefs','calendar backup preflight must delegate schedule.reminded.date to validReminder'])assert.ok(r.output.includes(message),r.output);
});

test('photo call shapes cannot be supplied by comments, strings or a different receiver',()=>{
 const methods='photoStore.readRaw(); photoStore.validBlob(b); photoStore.save(blob); photoStore.clear();';
 for(const fake of ['/* '+methods+' */',JSON.stringify(methods)+';',methods.replaceAll('photoStore.','other.photoStore.'),methods.replace('validBlob(b)','validBlob(null)').replace('save(blob)','save(null)')]){
   const r=runFixture({'calendar.html':validCalendarPhotoPage.replace(methods,fake)});
   assert.equal(r.status,1,r.output);
   assert.ok(r.output.includes('calendar photo page must call canonical readRaw, validBlob, save and clear'),r.output);
 }
 const r=runFixture({'settings.js':validCalendarSettings.replaceAll('calendarPhotoStore.','other.calendarPhotoStore.')});
 assert.equal(r.status,1,r.output);
 assert.ok(r.output.includes('settings.js must use canonical snowfallCalendarPhotoStore normal operations and privileged rollback'),r.output);
});

test('both calendar reminder sources must retain their actual validation arguments',()=>{
 for(const [arg,wrong] of [['value','""'],['raw','""']]){
   const r=runFixture({'apps/calendar/runtime.js':validCalendarRuntime.replace('validReminder('+arg+')','validReminder('+wrong+')')});
   assert.equal(r.status,1,r.output);
   assert.ok(r.output.includes('calendar runtime must bind and use canonical event, preference and reminder validators'),r.output);
 }
});

test('theme backup must delegate its actual record value to the registered theme owner',()=>{
  for(const replacement of [
    'if(k==="little-phone-beauty-v1")return true;',
    'if(k==="little-phone-beauty-v1")return Boolean(window.snowfallTheme?.validRecord({}));',
    'if(k==="little-phone-beauty-v1")return Boolean(other.snowfallTheme?.validRecord(v));',
    '/* if(k==="little-phone-beauty-v1")return Boolean(window.snowfallTheme?.validRecord(v)); */'
  ]){
    const settings=validCalendarSettings.replace('if(k==="little-phone-beauty-v1")return Boolean(window.snowfallTheme?.validRecord(v));',replacement);
    const r=runFixture({'settings.js':settings});
    assert.equal(r.status,1,r.output);
    assert.ok(r.output.includes('theme backup preflight must delegate little-phone-beauty-v1 to snowfallTheme.validRecord'),r.output);
  }
});

test('theme parts backup delegates every owned key and actual value',()=>{
  for(const key of ["snowfall-theme-sets-v1","snowfall-desktop-parts-v1","snowfall-comm-parts-v1","snowfall-encounter-parts-v1"]){
    const call='if(k==="'+key+'")return Boolean(window.snowThemeParts?.validRecord(k,v));';
    for(const bad of [call.replace('(k,v)','("wrong",v)'),call.replace('(k,v)','(k,{})'),call.replace('window.snowThemeParts','other.snowThemeParts'),'/* '+call+' */']){
      const r=runFixture({'settings.js':validCalendarSettings.replace(call,bad)});
      assert.equal(r.status,1,r.output);
      assert.ok(r.output.includes('theme parts backup preflight must delegate '+key),r.output);
    }
  }
});

test('reply scripts load in dependency order and preference writes stay with the owner', () => {
  const result = runFixture({
    'index.html': shell([...replyScripts].reverse().concat(order.slice(replyScripts.length))),
    'other.js': 'localStorage.removeItem("snowfall-reply-mode-v1");'
  });
  assert.equal(result.status, 1);
  assert.match(result.output, /script order must be modules\/reply-stream\/wire.js -> modules\/reply-jobs\/index.js/);
  assert.match(result.output, /snowfall-reply-mode-v1 belongs to modules\/reply-stream\/index.js/);
});
