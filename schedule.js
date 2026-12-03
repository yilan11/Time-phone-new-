// 课程表（雪落机内部 App）。改编自用户提供的 class_schedule.html。
// 存储：只读写 snowfall-app-timetable-v1；旧版独立页的 timetable.v1 只读导入，不改不删。
// 原数据无法读取时进入只读保护：不覆盖、不清空，可复制原始数据。
(()=>{'use strict';
const {key:KEY,version:VERSION,isTime,validCourse,validSettings,validRecord}=window.snowfallTimetableRecord;
const LEGACY_KEY='timetable.v1';
const $=id=>document.getElementById(id),days=['星期一','星期二','星期三','星期四','星期五','星期六','星期日'];
const toMins=s=>{const [h,m]=String(s||'00:00').split(':').map(Number);return h*60+m};
const fromMins=m=>{m=Math.max(0,Math.min(23*60+59,m));return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`};
const defaultDay=()=>Array.from({length:6},(_,i)=>({start:fromMins(8*60+i*50),end:fromMins(8*60+i*50+45)}));
const clone=o=>JSON.parse(JSON.stringify(o));
let lastRaw=null; // Exact current-key snapshot, including absence; never serialize legacy data as the baseline.
let record=null,courses=[],settings=days.map(defaultDay),prefs={theme:'light'};
let readOnly=false,rawBad=null,editId=null,weekOffset=0,weekendView=false,draft=null,bgSaving=false;

const mondayOf=d=>{const x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));x.setHours(12,0,0,0);return x};
const dateStr=d=>`${d.getMonth()+1}/${d.getDate()}`;
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const endOf=c=>c.periodEnd??c.period;
// 卡片颜色只做一层淡淡的色调，叠在玻璃底上
const tint=c=>{const m=/^#([0-9a-f]{6})$/i.exec(c||'');if(!m)return 'rgba(229,229,229,.08)';const n=parseInt(m[1],16);return `rgba(${n>>16&255},${n>>8&255},${n&255},.08)`};
let toastTimer=0;
function toast(s){const t=$('toast');t.textContent=s;t.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',2300)}

// ---------- 数据校验（适配层） ----------
function adopt(o){record=o;courses=o.courses.map(c=>Object.assign({},c,{id:String(c.id??('c'+Math.random().toString(36).slice(2)))}));settings=clone(o.settings);prefs=Object.assign({theme:'light'},o.prefs&&typeof o.prefs==='object'?o.prefs:{})}
function load(){
  let raw=null;
  try{raw=localStorage.getItem(KEY)}catch{protect(null,'浏览器不允许读取本机存储，课程表暂时无法保存。');return}
  lastRaw=raw;
  if(raw!==null){
    let o;try{o=JSON.parse(raw)}catch{protect(raw,'原课程表记录无法读取（格式损坏）。为保护原数据，已暂停保存。');return}
    if(!validRecord(o)){protect(raw,o&&o.version>VERSION?'这份课程表来自更新的版本，当前版本不能安全修改，已暂停保存。':'原课程表记录的结构无法识别。为保护原数据，已暂停保存。');return}
    adopt(o);return}
  // 新键没有数据：尝试只读导入旧版独立课程表（timetable.v1），旧数据保留不动
  try{const old=localStorage.getItem(LEGACY_KEY);if(old){const o=JSON.parse(old);if(o&&Array.isArray(o.courses)&&o.courses.every(validCourse)&&(validSettings(o.settings)||o.settings===undefined)){adopt({version:VERSION,courses:o.courses,settings:validSettings(o.settings)?o.settings:days.map(defaultDay),prefs:{theme:'light'}});setTimeout(()=>toast('已读取旧版课程表数据，原数据保留不动'),300)}}}catch{}
}
function protect(raw,msg){readOnly=true;rawBad=raw;$('dataNoticeText').textContent=msg+'可以先复制原始数据备份。';$('copyRaw').hidden=raw===null;$('dataNotice').hidden=false}
function save(backgroundCommit=false){
  if(bgSaving&&!backgroundCommit){toast('背景正在保存，请稍后再试');return false}
  if(readOnly){toast('未保存：原数据受保护');return false}
  const base=record&&typeof record==='object'?record:{};
  const obj=Object.assign({},base,{version:VERSION,courses,settings,prefs,updatedAt:Date.now()});
  try{
    const current=localStorage.getItem(KEY);
    if(current!==lastRaw){
      protect(current,'课程表数据已在其他页面更新或删除，本次修改未保存。请先保留需要的内容，再重新打开课程表读取最新数据。');
      toast('未保存：课程表数据已变更，请重新打开课程表');return false;
    }
    const next=JSON.stringify(obj);
    localStorage.setItem(KEY,next);lastRaw=next;record=obj;return true;
  }catch{toast('保存失败：本机存储不可用或已满，当前修改没有保存');return false}
}

// ---------- 主题 ----------
function applyTheme(){document.documentElement.dataset.theme=prefs.theme==='dark'?'dark':'light'}
$('theme').onclick=()=>{if(bgSaving)return;const before=prefs;prefs=Object.assign({},prefs,{theme:prefs.theme==='dark'?'light':'dark'});if(!readOnly&&!save())prefs=before;applyTheme()};

// ---------- 渲染 ----------
function weekStart(){const b=mondayOf(new Date());b.setDate(b.getDate()+weekOffset*7);return b}
function render(){
  const start=weekStart(),end=addDays(start,6),viewDays=weekendView?[5,6]:[0,1,2,3,4],todayIdx=weekOffset===0?(new Date().getDay()+6)%7:-1;
  $('weekTitle').textContent=`${start.getFullYear()}年 ${dateStr(start)} — ${dateStr(end)}`;
  document.documentElement.style.setProperty('--daycols',String(viewDays.length));
  const head=$('weekHead');head.textContent='';const th=document.createElement('div');th.className='weekday corner';th.setAttribute('aria-hidden','true');head.append(th);
  for(const i of viewDays){const d=addDays(start,i),e=document.createElement('div');e.className='weekday'+(i===todayIdx?' today':'');e.setAttribute('aria-label',days[i]+' '+dateStr(d));const w=document.createElement('span');w.className='wd';w.textContent=days[i].slice(2);const s=document.createElement('span');s.className='date';s.textContent=i===todayIdx?'今':String(d.getDate());e.append(w,s);head.append(e)}
  const max=Math.max(...settings.map(a=>a.length),1),table=$('table');table.textContent='';
  table.style.gridTemplateRows=`repeat(${max},minmax(68px,auto))`;
  const timeRef=settings[viewDays[0]],visible=courses.filter(c=>viewDays.includes(c.day));
  for(let p=0;p<max;p++){
    const time=document.createElement('div');time.className='timecell';time.style.gridColumn='1';time.style.gridRow=String(p+1);
    const b=document.createElement('b');b.textContent=String(p+1);b.setAttribute('aria-label',`第${p+1}节`);const sp=document.createElement('span');sp.textContent=timeRef[p]?.start||'—';const ep=document.createElement('span');ep.textContent=timeRef[p]?.end||'';time.append(b,sp,ep);table.append(time);
    for(const d of viewDays){
      const col=String(viewDays.indexOf(d)+2);
      if(p>=settings[d].length){const cell=document.createElement('div');cell.className='coursecell';cell.style.gridColumn=col;cell.style.gridRow=String(p+1);cell.classList.add('off');table.append(cell);continue}
      const occ=visible.find(c=>c.day===d&&c.period<=p&&endOf(c)>=p);
      if(occ){if(occ.period===p){
        const card=document.createElement('div');card.className='course';card.style.setProperty('--tint',tint(occ.color));
        const last=Math.min(endOf(occ),settings[d].length-1);card.style.gridColumn=col;card.style.gridRow=`${p+1} / span ${last-occ.period+1}`;
        card.tabIndex=0;card.setAttribute('role','button');
        const n=document.createElement('strong');n.textContent=occ.name;card.append(n);
        [`${isTime(occ.start||'')?occ.start:(settings[d][occ.period]?.start||'')}–${isTime(occ.end||'')?occ.end:(settings[d][endOf(occ)]?.end||'')}`,occ.room||'',occ.note||''].forEach(t=>{const x=document.createElement('div');x.className='detail';x.textContent=t;card.append(x)});
        card.onclick=()=>openCourse(occ);card.onkeydown=e=>{if(e.key==='Enter')openCourse(occ)};table.append(card)}
        continue}
      const cell=document.createElement('div');cell.className='coursecell';cell.style.gridColumn=col;cell.style.gridRow=String(p+1);
      const blank=document.createElement('div');blank.className='course empty';blank.setAttribute('aria-label',`${days[d]}第${p+1}节，空`);blank.onclick=()=>openCourse(null,d,p);cell.append(blank);table.append(cell)
    }
  }
}

// ---------- 课程编辑 ----------
function fillPeriod(day,chosen=[]){const pk=$('periodPicker');pk.textContent='';settings[day].forEach((t,i)=>{const w=document.createElement('label');w.className='periodpick';const cb=document.createElement('input');cb.type='checkbox';cb.value=i;cb.checked=chosen.includes(i);cb.onchange=updateTimes;const s=document.createElement('span');s.textContent=`第${i+1}节`;w.append(cb,s);pk.append(w)});updateTimes()}
function selectedPeriods(){return [...$('periodPicker').querySelectorAll('input:checked')].map(x=>Number(x.value)).sort((a,b)=>a-b)}
function updateTimes(){const d=Number($('day').value),ps=selectedPeriods();if(ps.length){$('start').value=settings[d][ps[0]]?.start||'';$('end').value=settings[d][ps[ps.length-1]]?.end||''}}
function openCourse(c=null,d=0,p=0){
  editId=c?.id||null;$('courseTitle').textContent=c?'编辑课程':'添加课程';$('deleteCourse').hidden=!c;
  $('name').value=c?.name||'';$('room').value=c?.room||'';$('note').value=c?.note||'';
  const color=c?.color||'#e5e5e5';if(![...$('color').options].some(o=>o.value===color)){const o=document.createElement('option');o.value=color;o.textContent='原颜色';$('color').append(o)}$('color').value=color;
  $('day').textContent='';days.forEach((x,i)=>{const o=document.createElement('option');o.value=i;o.textContent=x;$('day').append(o)});$('day').value=String(c?.day??d);
  // Select only the actual period controls; a legacy span may exceed the current day.
  const chosen=c?settings[c.day].map((_,i)=>i).filter(i=>i>=c.period&&i<=endOf(c)):[p];fillPeriod(Number($('day').value),chosen);
  // 课程自定义过的时间（存于 start/end 字段时）回填
  if(c&&isTime(c.start||'')&&isTime(c.end||'')){$('start').value=c.start;$('end').value=c.end}
  open('courseOverlay')}
function open(id){$(id).classList.add('open');document.body.style.overflow='hidden'}
function close(id){$(id).classList.remove('open');if(!document.querySelector('.overlay.open'))document.body.style.overflow=''}
$('day').onchange=()=>fillPeriod(Number($('day').value),[]);
$('addCourse').onclick=()=>openCourse();$('cancelCourse').onclick=()=>close('courseOverlay');
$('courseOverlay').onclick=e=>{if(e.target===$('courseOverlay'))close('courseOverlay')};
$('deleteCourse').onclick=()=>{const c=courses.find(x=>x.id===editId);if(!c)return;if(!confirm(`删除「${c.name}」？`))return;const before=courses;courses=courses.filter(x=>x.id!==editId);if(!save()){courses=before;return}close('courseOverlay');render();toast('课程已删除')};
$('saveCourse').onclick=()=>{
  const name=$('name').value.trim(),day=Number($('day').value),ps=selectedPeriods(),start=$('start').value,end=$('end').value;
  const before=courses;
  if(!name){ // 原课程表行为：名称留空 = 清空所选课节
    if(!ps.length&&!editId){toast('请填写课程名称');return}
    const a=ps[0],b=ps[ps.length-1],hit=courses.filter(c=>c.id===editId||(ps.length&&c.day===day&&c.period<=b&&endOf(c)>=a));
    if(hit.length&&!confirm(`名称为空，将清空所选课节里的 ${hit.length} 门课程，继续？`))return;
    courses=courses.filter(c=>!hit.includes(c));if(!save()){courses=before;return}close('courseOverlay');render();toast('空白课节已保存');return}
  if(!ps.length){toast('请至少选择一节课');return}
  const period=ps[0],periodEnd=ps[ps.length-1];
  for(let i=period;i<=periodEnd;i++)if(!ps.includes(i)){toast('请选择连续课节，不能跳选');return}
  if(!start||!end||start>=end){toast('请检查课程开始与结束时间');return}
  const clash=courses.filter(c=>c.id!==editId&&c.day===day&&c.period<=periodEnd&&endOf(c)>=period);
  if(clash.length&&!confirm(`这些课节已有：${clash.map(c=>c.name).join('、')}。保存会替换它们，继续？`))return;
  const old=courses.find(c=>c.id===editId)||{};
  const item=Object.assign({},old,{id:editId||String(Date.now()),name,day,period,periodEnd,room:$('room').value.trim(),note:$('note').value.trim(),color:$('color').value});
  // 时间与课节默认时间不同才单独记下（可选字段，不影响原结构）
  if(start!==settings[day][period]?.start||end!==settings[day][periodEnd]?.end){item.start=start;item.end=end}else{delete item.start;delete item.end}
  courses=courses.filter(c=>c.id!==editId&&!clash.includes(c));courses.push(item);
  if(!save()){courses=before;return}close('courseOverlay');render();toast('课程已保存')};

// ---------- 周切换 / 周末布局 ----------
$('weekendToggle').onclick=()=>{weekendView=!weekendView;$('weekendToggle').textContent=weekendView?'显示工作日':'显示周末';render()};
$('prev').onclick=()=>{weekOffset--;render()};$('next').onclick=()=>{weekOffset++;render()};$('current').onclick=()=>{weekOffset=0;render()};

// ---------- 课节设置（在草稿上改，保存才生效） ----------
$('settings').onclick=()=>{draft=clone(settings);renderSettings();open('settingsOverlay')};
$('cancelSettings').onclick=()=>{draft=null;close('settingsOverlay')};
$('settingsOverlay').onclick=e=>{if(e.target===$('settingsOverlay')){draft=null;close('settingsOverlay')}};
$('globalAdd').onclick=()=>{if(draft.some(p=>p.length>=20)){toast('每天最多 20 节');return}draft.forEach(p=>{const a=toMins(p.at(-1)?.end||'08:00')+10;p.push({start:fromMins(a),end:fromMins(a+45)})});renderSettings()};
$('globalRemove').onclick=()=>{if(draft[0].length<=1){toast('至少保留一节课');return}draft.forEach(p=>{if(p.length>1)p.pop()});renderSettings()};
function renderSettings(){const box=$('settingsBody');box.textContent='';draft.forEach((periods,di)=>{
  const sec=document.createElement('section');sec.className='settingday';const h=document.createElement('h3');h.textContent=`${days[di]} · ${periods.length} 节`;sec.append(h);
  periods.forEach((t,i)=>{const row=document.createElement('div');row.className='periodrow';const s=document.createElement('span');s.textContent=`第${i+1}节`;const a=document.createElement('input');a.type='time';a.value=t.start;a.setAttribute('aria-label',`${days[di]}第${i+1}节开始`);a.onchange=()=>t.start=a.value;const b=document.createElement('input');b.type='time';b.value=t.end;b.setAttribute('aria-label',`${days[di]}第${i+1}节结束`);b.onchange=()=>t.end=b.value;row.append(s,a,b);sec.append(row)});
  const act=document.createElement('div');act.className='actions';const r=document.createElement('button');r.type='button';r.className='btn small';r.textContent='恢复默认6节';r.onclick=()=>{draft[di]=defaultDay();renderSettings()};act.append(r);sec.append(act);box.append(sec)})}
$('saveSettings').onclick=()=>{
  for(let d=0;d<7;d++)for(let p=0;p<draft[d].length;p++){const t=draft[d][p];if(!isTime(t.start)||!isTime(t.end)||t.start>=t.end){toast(`${days[d]} 第${p+1}节时间设置不合理`);return}}
  const dropped=courses.filter(c=>c.period>=draft[c.day].length);
  if(dropped.length&&!confirm(`课节减少后，${dropped.map(c=>c.name).join('、')} 超出范围会被删除，继续？`))return;
  const bs=settings,bc=courses;settings=draft;courses=courses.filter(c=>!dropped.includes(c)).map(c=>endOf(c)>=settings[c.day].length?Object.assign({},c,{periodEnd:settings[c.day].length-1}):c);
  if(!save()){settings=bs;courses=bc;return}draft=null;close('settingsOverlay');render();toast('课节设置已保存')};

// ---------- 背景图：整页一张（课程表里外不再分开） ----------
// 模式存 prefs.bgAll（default/custom/none），自选图片存 IndexedDB 的 background 记录（不进 localStorage、不进备份）。
// 旧版分开的 prefs.bgGrid / prefs.bgPage 和对应图片保留不动，只用来推出第一次的显示。
const BG_DEFAULT='snowfall-assets/schedule-bg.jpg',BG_DB='snowfall-schedule-bg-v1',BG_STORE='images';
let bgUrl='',pend=null,pickGeneration=0;const pendUrls=[];
function idb(){return new Promise((res,rej)=>{if(!window.indexedDB)return rej(new Error('no idb'));const r=indexedDB.open(BG_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(BG_STORE);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function idbGet(k){const db=await idb();return new Promise((res,rej)=>{const q=db.transaction(BG_STORE).objectStore(BG_STORE).get(k);q.onsuccess=()=>{res(q.result||null);db.close()};q.onerror=()=>{rej(q.error);db.close()}})}
// Run the synchronous preference write while the image transaction is still abortable.
// The two stores are not one atomic database; compensate if IDB aborts after that write.
async function idbPut(k,blob,commit){
  const db=await idb();
  try{await new Promise((res,rej)=>{
    const t=db.transaction(BG_STORE,'readwrite');let cause;
    t.oncomplete=res;t.onabort=()=>rej(cause||t.error||new Error('background transaction aborted'));
    const q=t.objectStore(BG_STORE).put(blob,k);
    q.onsuccess=()=>{try{commit()}catch(e){cause=e;try{t.abort()}catch{rej(e)}}};
  })}finally{db.close()}
}
const okMode=v=>v==='default'||v==='custom'||v==='none';
function bgState(){
  if(okMode(prefs.bgAll))return {mode:prefs.bgAll,key:prefs.bgAllKey==='grid'?'grid':'background'};
  if(prefs.bgPage==='custom'||prefs.bg==='custom')return {mode:'custom',key:'background'};
  if(prefs.bgGrid==='custom')return {mode:'custom',key:'grid'};
  if(prefs.bgGrid==='none'&&(prefs.bgPage===undefined||prefs.bgPage==='none'))return {mode:'none',key:'background'};
  return {mode:'default',key:'background'}}
// 看图片整体偏亮还是偏暗，决定文字用深色还是浅色
function tone(url){return new Promise(res=>{const i=new Image();i.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.drawImage(i,0,0,24,24);const d=x.getImageData(0,0,24,24).data;let L=0;for(let k=0;k<d.length;k+=4)L+=.2126*d[k]+.7152*d[k+1]+.0722*d[k+2];res(L/(d.length/4)/255)}catch{res(1)}};i.onerror=()=>res(1);i.src=url})}
async function setBg(url){const r=document.documentElement;
  if(!url){r.style.removeProperty('--tt-bg');r.classList.remove('has-bg','tone-dark');return}
  r.style.setProperty('--tt-bg',`url("${url}")`);r.classList.add('has-bg');r.classList.toggle('tone-dark',(await tone(url))<.55)}
async function applyBg(){const st=bgState();if(bgUrl){URL.revokeObjectURL(bgUrl);bgUrl=''}
  if(st.mode==='none'){await setBg('');return}
  if(st.mode==='custom'){try{const b=await idbGet(st.key);if(b instanceof Blob){bgUrl=URL.createObjectURL(b);await setBg(bgUrl);return}}catch{}toast('没找到自选背景，先显示初始样子')}
  await setBg(BG_DEFAULT)}
async function shrink(file){ // 压缩到长边 1600，减少占用
  const url=URL.createObjectURL(file);try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});
    const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('encode')),'image/jpeg',.85))}finally{URL.revokeObjectURL(url)}}
function showPreview(){while(pendUrls.length)URL.revokeObjectURL(pendUrls.pop());
  let u='';if(pend.mode==='default')u=BG_DEFAULT;else if(pend.mode==='custom'){if(pend.blob){u=URL.createObjectURL(pend.blob);pendUrls.push(u)}else u=bgUrl||BG_DEFAULT}
  $('bgPreview').style.backgroundImage=u?`url("${u}")`:'none';
  $('bgHint').textContent=pend.mode==='none'?'不用背景：只有底色。':pend.mode==='default'?'初始背景：云和海鸥。':'自己选的图片，铺满整个课程表。'}
$('bgBtn').onclick=()=>{if(bgSaving)return;pickGeneration++;pend=Object.assign({blob:null},bgState());showPreview();open('bgOverlay')};
function closeBg(){pickGeneration++;pend=null;while(pendUrls.length)URL.revokeObjectURL(pendUrls.pop());close('bgOverlay')}
$('bgCancel').onclick=()=>{if(!bgSaving)closeBg()};$('bgOverlay').onclick=e=>{if(!bgSaving&&e.target===$('bgOverlay'))closeBg()};
$('bgAlbum').onclick=()=>$('bgFile').click();$('bgCamera').onclick=()=>$('bgCam').click();
const pick=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f||!pend||bgSaving)return;if(!/^image\//.test(f.type)){toast('请选择图片');return}
  const generation=++pickGeneration;
  try{const blob=await shrink(f);if(generation!==pickGeneration||!pend||bgSaving)return;pend={mode:'custom',key:'background',blob};showPreview()}catch{if(generation===pickGeneration&&pend&&!bgSaving)toast('这张图片读不出来，换一张试试')}};
$('bgFile').onchange=pick;$('bgCam').onchange=pick;
$('bgDefault').onclick=()=>{if(bgSaving||!pend)return;pickGeneration++;pend={mode:'default',key:'background',blob:null};showPreview()};
$('bgNone').onclick=()=>{if(bgSaving||!pend)return;pickGeneration++;pend={mode:'none',key:'background',blob:null};showPreview()};
$('bgSave').onclick=async()=>{
  if(bgSaving||!pend)return;
  if(readOnly){toast('未保存：原数据受保护');return}
  const choice=pend,previousPrefs=prefs,previousRecord=record;
  const previousRaw=lastRaw;
  let writtenRaw=null,preferenceFailed=false;
  const controls=[...$('bgOverlay').querySelectorAll('button,input')];
  bgSaving=true;pickGeneration++;controls.forEach(n=>n.disabled=true);
  const commit=()=>{
    prefs=Object.assign({},previousPrefs,{bgAll:choice.mode,bgAllKey:choice.mode==='custom'?choice.key:'background'});
    if(!save(true)){preferenceFailed=true;throw new Error('preferences not saved')}
    writtenRaw=lastRaw;
  };
  try{
    if(choice.mode==='custom'&&choice.blob)await idbPut('background',choice.blob,commit);
    else commit();
  }catch{
    prefs=previousPrefs;record=previousRecord;
    if(writtenRaw!==null){
      // Do not overwrite a newer value written by another document during compensation.
      try{
        const current=localStorage.getItem(KEY);
        if(current===writtenRaw){if(previousRaw===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,previousRaw)}
        else if(current!==previousRaw)throw new Error('concurrent timetable write');
        lastRaw=previousRaw;
      }catch{
        let latest=null;try{latest=localStorage.getItem(KEY)}catch{}
        protect(latest,'背景保存中断，课程表记录自动恢复失败。已暂停保存，请保留原始记录后重新检查。');
        toast('保存失败：自动恢复未完成');
        bgSaving=false;controls.forEach(n=>n.disabled=false);return;
      }
    }
    if(!preferenceFailed)toast('保存失败：背景未更换，请检查本机存储');
    bgSaving=false;controls.forEach(n=>n.disabled=false);return;
  }
  closeBg();
  try{await applyBg();toast('背景已更换')}finally{bgSaving=false;controls.forEach(n=>n.disabled=false)}
};

// ---------- 损坏数据备份 ----------
$('copyRaw').onclick=async()=>{try{await navigator.clipboard.writeText(rawBad||'');toast('原始数据已复制')}catch{const t=document.createElement('textarea');t.value=rawBad||'';document.body.append(t);t.select();try{document.execCommand('copy');toast('原始数据已复制')}catch{toast('复制失败')}t.remove()}};

load();applyTheme();applyBg();render();
window.__snowTimetable={get:()=>clone({courses,settings,prefs,readOnly})}; // 只读，供测试/调试查看
})();
