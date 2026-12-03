
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const EVENT_KEY='schedule.calendar.v1', PREF_KEY='schedule.calendar.preferences.v1', REMIND_KEY='schedule.reminded.date';
const DEFAULT_CAPTION='˶ᗜ - ᗜ˶';
const MONTHS=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const makeDate=(y,m,d)=>{const v=new Date(0);v.setHours(12,0,0,0);v.setFullYear(y,m,d);return v};
const dateKey=d=>`${String(d.getFullYear()).padStart(4,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function parseDate(k){
 if(typeof k!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(k))return null;
 const [y,m,d]=k.split('-').map(Number),v=makeDate(y,m-1,d);
 return y>=1&&y<=9999&&dateKey(v)===k?v:null;
}
const monthOf=d=>makeDate(d.getFullYear(),d.getMonth(),1);
const defaults=()=>({version:1,caption:DEFAULT_CAPTION,manualDate:null,decorations:{}});
let today=dateKey(new Date()),selected=today,view=monthOf(new Date()),events=[],prefs=defaults();
let editId=null,modalDates=[],multiMode=false,multiDates=[],decorationTarget=null,busy=false,toastTimer,lastFocus;
const blocked=new Set(),modalIds=['modalWrap','captionWrap','dateWrap','decorationWrap'];
const length=s=>Array.from(s).length;
function toast(msg){const t=$('toast');clearTimeout(toastTimer);t.textContent=msg;t.style.display='block';toastTimer=setTimeout(()=>t.style.display='none',3400);try{window.rain?.toast?.(msg)}catch{}}
function decode(v){return typeof v==='string'?JSON.parse(v):v}
function validEvents(v){return Array.isArray(v)&&v.every(e=>e&&typeof e==='object'&&!Array.isArray(e)&&typeof e.id==='string'&&!!e.id&&parseDate(e.date)&&typeof e.title==='string'&&(e.note==null||typeof e.note==='string')&&(e.createdAt===undefined||Number.isFinite(e.createdAt)))}
function validPrefs(v){
 return !!v&&typeof v==='object'&&!Array.isArray(v)&&
  (v.version===undefined||v.version===1)&&(v.caption===undefined||typeof v.caption==='string')&&
  (v.manualDate===undefined||v.manualDate===null||v.manualDate===''||!!parseDate(v.manualDate))&&
  (v.decorations===undefined||(v.decorations&&typeof v.decorations==='object'&&!Array.isArray(v.decorations)&&
   Object.entries(v.decorations).every(([key,d])=>!!parseDate(key)&&d&&typeof d==='object'&&!Array.isArray(d)&&
    (d.emoji===undefined||typeof d.emoji==='string')&&(d.color===undefined||d.color===null||(typeof d.color==='string'&&/^#[0-9a-f]{6}$/i.test(d.color)))&&
    (d.bold===undefined||typeof d.bold==='boolean')&&(d.dot===undefined||typeof d.dot==='boolean')&&(d.note===undefined||typeof d.note==='string'))));
}
let calendarStorageWarning=null;
function showCalendarStorageWarning(){
 if(!blocked.size)return;
 if(!calendarStorageWarning){
  calendarStorageWarning=document.createElement('div');calendarStorageWarning.id='calendarStorageWarning';calendarStorageWarning.className='calendar-storage-warning';
  const text=document.createElement('div');
  const reset=document.createElement('button');reset.type='button';reset.textContent='明确重置异常日历数据';
  reset.onclick=async()=>{
   if(!confirm('这会清除当前无法读取的日历数据项（可能包括全部日程、日历偏好或今日提醒标记），且不可撤销。建议先导出备份。确定吗？'))return;
   const keys=[...blocked];
   try{
    for(const key of keys){
     const value=key===EVENT_KEY?[]:key===PREF_KEY?defaults():'';
     if(window.rain?.storage?.set){const result=await window.rain.storage.set(key,value);if(result===false)throw new Error('宿主存储拒绝重置 '+key)}
     localStorage.removeItem(key);
    }
    keys.forEach(key=>blocked.delete(key));
    if(keys.includes(EVENT_KEY))events=[];
    if(keys.includes(PREF_KEY))prefs=defaults();
    calendarStorageWarning.remove();calendarStorageWarning=null;
    render();toast('异常日历数据已明确重置。');
    if(keys.includes(REMIND_KEY))checkDailyReminders();
   }catch(e){text.textContent='重置未能完成：'+e.message+'。异常数据仍按保护状态处理。'}
  };
  calendarStorageWarning.append(text,reset);document.body.append(calendarStorageWarning);
 }
 calendarStorageWarning.firstElementChild.textContent='日历存储读取失败或数据结构异常：'+[...blocked].join('、')+'。已暂停这些数据项的自动保存和提醒标记写入。请先导出备份；确认不需要恢复原数据后，再明确重置。';
}
async function readData(key,valid,fallback){
 let damaged=false,unreadable=false;
 try{
  if(window.rain?.storage?.get){
   const raw=await window.rain.storage.get(key);
   if(raw!=null){const value=decode(raw);if(valid(value))return value;damaged=true}
  }
 }catch{unreadable=true}
 try{
  const raw=localStorage.getItem(key);
  if(raw!=null){const value=decode(raw);if(valid(value)&&!damaged&&!unreadable)return value;damaged=true}
 }catch{unreadable=true}
 if(damaged||unreadable){
  blocked.add(key);toast(damaged?'检测到日历数据格式异常，原始数据已保留并暂停写入。':'日历存储暂不可读，已暂停该数据项的写入。');
  showCalendarStorageWarning();
 }
 return fallback;
}
async function writeData(key,value){
 if(blocked.has(key)){toast('原始日历数据仍处于保护状态，已阻止覆盖。');showCalendarStorageWarning();return false}
 if(window.rain?.storage?.set){try{const result=await window.rain.storage.set(key,value);if(result===false){toast('日历适配存储拒绝写入，本次修改未保存。');return false}}catch{toast('日历适配存储暂不可用，本次修改未保存。');return false}}
 try{localStorage.setItem(key,JSON.stringify(value));return true}catch{toast('保存失败：本地存储不可用或已满。本次修改未保存，请释放空间后重试。');return false}
}
function normalizePrefs(v){
 const result={...defaults(),...v,decorations:{}};
 if(typeof v.caption==='string'&&v.caption.trim())result.caption=Array.from(v.caption).slice(0,120).join('');
 if(parseDate(v.manualDate))result.manualDate=v.manualDate;
 for(const [k,d] of Object.entries(v.decorations||{})){
  if(!parseDate(k)||!d||typeof d!=='object')continue;
  result.decorations[k]={...d,emoji:typeof d.emoji==='string'?Array.from(d.emoji).slice(0,16).join(''):'',color:typeof d.color==='string'&&/^#[0-9a-f]{6}$/i.test(d.color)?d.color:null,bold:d.bold===true,dot:d.dot===true,note:typeof d.note==='string'?Array.from(d.note).slice(0,1000).join(''):''};
 }
 return result;
}
async function savePrefs(next){if(!await writeData(PREF_KEY,next))return false;prefs=next;render();return true}
async function saveEvents(next){if(!await writeData(EVENT_KEY,next))return false;events=next;render();return true}
function clonePrefs(){return {...prefs,decorations:{...prefs.decorations}}}
function fmtLabel(k){const d=parseDate(k);return d?`${d.getMonth()+1}月${d.getDate()}日`:k}
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el}
function render(){
 const y=view.getFullYear(),m=view.getMonth();
 $('monthNumber').textContent=String(m+1).padStart(2,'0');$('yearNumber').textContent=String(y).padStart(4,'0');$('monthEnglish').textContent=MONTHS[m];
 $('monthLabel').setAttribute('aria-label',`${y}年${m+1}月`);$('caption').textContent=prefs.caption;
 $('dateMode').textContent=prefs.manualDate?`手动日期 · ${prefs.manualDate}`:`跟随现实日期 · ${today}`;
 $('prevMonth').disabled=y===1&&m===0;$('nextMonth').disabled=y===9999&&m===11;
 const start=makeDate(y,m,1-view.getDay()),grid=$('calendarGrid');grid.replaceChildren();
 for(let i=0;i<42;i++){
  const d=makeDate(start.getFullYear(),start.getMonth(),start.getDate()+i),k=dateKey(d),deco=prefs.decorations[k]||{};
  const day=node('button','day'+(d.getMonth()!==m?' muted':'')+(k===today?' today':'')+(k===selected&&!multiMode?' selected':'')+(multiMode&&multiDates.includes(k)?' multi-selected':''));
  day.type='button';day.dataset.date=k;day.disabled=!parseDate(k);day.setAttribute('aria-pressed',String(multiMode?multiDates.includes(k):k===selected));
  if(k===today)day.setAttribute('aria-current','date');
  const count=events.filter(e=>e.date===k).length;
  day.setAttribute('aria-label',`${k}${k===today?' 今天':''}${deco.emoji?' '+deco.emoji:''}${deco.note?'，备注：'+deco.note:''}${count?'，'+count+'项日程':''}`);
  const number=node('span','day-number',d.getDate());if(deco.color)number.style.color=deco.color;if(deco.bold)number.style.fontWeight='700';
  day.append(node('span','day-emoji',deco.emoji||''),number);
  const dots=node('span','dots');if(deco.dot)dots.append(node('i','dot manual'));for(let j=0;j<Math.min(count,3);j++)dots.append(node('i','dot event-dot'));if(deco.note)dots.append(node('i','note-mark'));
  dots.setAttribute('aria-hidden','true');day.append(dots);
  day.addEventListener('click',()=>{if(busy)return;if(multiMode)multiDates=multiDates.includes(k)?multiDates.filter(x=>x!==k):[...multiDates,k];else selected=k;render()});grid.append(day);
 }
 $('multiHint').classList.toggle('active',multiMode);$('multiBtn').textContent=multiMode?'退出多选':'多选日期';$('addBtn').textContent=multiMode?'＋ 批量添加日程':'＋ 添加日程';
 $('clearMultiBtn').disabled=!multiDates.length;$('decorateBtn').disabled=multiMode;
 if(multiMode)$('multiHint').textContent=`多选日期模式：已选 ${multiDates.length} 天。点击日期可选择或取消，选好后点「批量添加日程」。`;
 $('selectedLabel').textContent=`${fmtLabel(selected)} · 日程`;
 const note=prefs.decorations[selected]?.note||'';$('selectedNote').textContent=note;$('selectedNote').hidden=!note;
 const list=events.filter(e=>e.date===selected).sort((a,b)=>a.title.localeCompare(b.title));$('eventCount').textContent=`${list.length} 项`;
 const box=$('eventList');box.replaceChildren();
 if(!list.length){box.append(node('div','empty','这一天没有日程'));return}
 for(const e of list){
  const el=node('article','event'),badge=node('div','datebadge'),body=node('div','eventbody'),actions=node('div','eventactions');
  badge.append(node('strong','',Number(selected.split('-')[2])),node('span','',`${Number(selected.split('-')[1])}月`));
  body.append(node('div','eventtitle',e.title),node('div','eventnote',e.note||''));
  const edit=node('button','smallbtn edit','编辑'),del=node('button','smallbtn del','删除');edit.onclick=()=>openEvent(e);
  del.onclick=()=>transaction(del,async()=>{if(await saveEvents(events.filter(x=>x.id!==e.id)))toast('已删除日程')});
  actions.append(edit,del);body.append(actions);el.append(badge,body);box.append(el);
 }
}
function openDialog(id,focus){
 if(busy)return;lastFocus=document.activeElement;
 for(const k of modalIds)$(k).classList.remove('open');
 $(id).classList.add('open');document.body.classList.add('modal-open');
 setTimeout(()=>{if($(id).classList.contains('open'))$(focus)?.focus()},0);
}
function closeDialog(id){if(busy)return;forceClose(id)}
function forceClose(id){$(id).classList.remove('open');if(!modalIds.some(k=>$(k).classList.contains('open')))document.body.classList.remove('modal-open');if(lastFocus?.isConnected)lastFocus.focus()}
async function transaction(button,fn){if(busy)return;busy=true;button.disabled=true;try{await fn()}catch(e){console.error('Calendar operation failed',e);toast('操作未完成，请重试；原存储未主动清空。')}finally{busy=false;button.disabled=false}}
function openEvent(e=null){
 if(multiMode&&!multiDates.length&&!e){toast('请先选择至少一个日期');return}
 editId=e?.id||null;modalDates=e?[e.date]:(multiMode?[...multiDates].sort():[selected]);
 $('modalTitle').textContent=e?'编辑日程':modalDates.length>1?'批量添加日程':'添加日程';$('eventDate').value=modalDates[0];
 $('eventDateSummary').textContent=modalDates.length>1?`已选择 ${modalDates.length} 个日期：${modalDates.join('、')}`:modalDates[0];
 $('eventName').value=e?.title||'';$('eventNote').value=e?.note||'';openDialog('modalWrap','eventName');
}
function openCaption(){$('captionInput').value=prefs.caption;$('captionError').textContent='';openDialog('captionWrap','captionInput')}
let lastCaptionTap=0;
$('caption').addEventListener('click',e=>{const now=Date.now();if(e.detail===0||now-lastCaptionTap<450){lastCaptionTap=0;openCaption()}else lastCaptionTap=now});
$('caption').addEventListener('dblclick',()=>{if(!$('captionWrap').classList.contains('open'))openCaption()});
$('saveCaptionBtn').onclick=()=>transaction($('saveCaptionBtn'),async()=>{
 const text=$('captionInput').value.trim();if(length(text)>120){$('captionError').textContent='文案最多 120 字，请缩短后再保存。';return}
 const next=clonePrefs();next.caption=text||DEFAULT_CAPTION;if(await savePrefs(next)){forceClose('captionWrap');toast('文案已保存')}
});
$('setDateBtn').onclick=()=>{const d=parseDate(prefs.manualDate||selected)||new Date();$('manualYear').value=d.getFullYear();$('manualMonth').value=d.getMonth()+1;$('manualDay').value=d.getDate();$('dateError').textContent='';openDialog('dateWrap','manualYear')};
$('saveDateBtn').onclick=()=>transaction($('saveDateBtn'),async()=>{
 const values=['manualYear','manualMonth','manualDay'].map(id=>$(id).value.trim());
 if(values.some(v=>!/^\d+$/.test(v))){$('dateError').textContent='请填写完整的年、月、日（只填整数）。';return}
 const [y,m,d]=values.map(Number),k=`${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
 const date=parseDate(k);if(!date){$('dateError').textContent='这个日期不存在，请检查年份（1–9999）、月份、天数或闰年。';return}
 const next=clonePrefs();next.manualDate=k;if(await savePrefs(next)){selected=k;view=monthOf(date);multiMode=false;multiDates=[];render();forceClose('dateWrap');toast('已设置显示日期，不改变系统时间')}
});
async function followToday(){const next=clonePrefs();next.manualDate=null;if(await savePrefs(next)){today=dateKey(new Date());selected=today;view=monthOf(new Date());multiMode=false;multiDates=[];render();forceClose('dateWrap');toast('已恢复跟随现实日期')}}
$('todayBtn').onclick=()=>transaction($('todayBtn'),followToday);$('followTodayBtn').onclick=()=>transaction($('followTodayBtn'),followToday);
$('decorateBtn').onclick=()=>{
 decorationTarget=selected;const d=prefs.decorations[selected]||{};$('decorationTitle').textContent=`装饰 ${fmtLabel(selected)}`;$('decorationDate').textContent=selected;
 $('decorationEmoji').value=d.emoji||'';$('decorationDot').checked=!!d.dot;$('decorationBold').checked=!!d.bold;$('decorationUseColor').checked=!!d.color;$('decorationColor').value=d.color||'#8581a6';$('decorationColor').disabled=!d.color;$('decorationNote').value=d.note||'';$('decorationError').textContent='';openDialog('decorationWrap','decorationEmoji');
};
$('decorationUseColor').onchange=()=>{$('decorationColor').disabled=!$('decorationUseColor').checked};
$('saveDecorationBtn').onclick=()=>transaction($('saveDecorationBtn'),async()=>{
 const emoji=$('decorationEmoji').value.trim(),note=$('decorationNote').value.trim();
 if(length(emoji)>16||length(note)>1000){$('decorationError').textContent='小标记最多 16 字，备注最多 1000 字。';return}
 const d={emoji,note,dot:$('decorationDot').checked,bold:$('decorationBold').checked,color:$('decorationUseColor').checked?$('decorationColor').value:null},next=clonePrefs();
 if(!emoji&&!note&&!d.dot&&!d.bold&&!d.color)delete next.decorations[decorationTarget];else next.decorations[decorationTarget]=d;
 if(await savePrefs(next)){forceClose('decorationWrap');toast('日期装饰已保存')}
});
$('clearDecorationBtn').onclick=()=>transaction($('clearDecorationBtn'),async()=>{const next=clonePrefs();delete next.decorations[decorationTarget];if(await savePrefs(next)){forceClose('decorationWrap');toast('已清除这一天的装饰，日程保留')}});
$('prevMonth').onclick=()=>{if(busy)return;view=makeDate(view.getFullYear(),view.getMonth()-1,1);render()};
$('nextMonth').onclick=()=>{if(busy)return;view=makeDate(view.getFullYear(),view.getMonth()+1,1);render()};
$('multiBtn').onclick=()=>{if(busy)return;multiMode=!multiMode;multiDates=[];render()};$('clearMultiBtn').onclick=()=>{if(busy)return;multiDates=[];render();toast('已清除日期选择')};
$('addBtn').onclick=()=>openEvent();$('cancelBtn').onclick=()=>closeDialog('modalWrap');
for(const id of modalIds)$(id).addEventListener('click',e=>{if(e.target===$(id))closeDialog(id)});
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>closeDialog(b.dataset.close));
document.addEventListener('keydown',e=>{
 const id=modalIds.find(k=>$(k).classList.contains('open'));if(!id)return;
 if(e.key==='Escape'&&!e.isComposing){e.preventDefault();closeDialog(id)}
 if(e.key==='Tab'){
  const items=[...$(id).querySelectorAll('button:not(:disabled),input:not(:disabled):not([hidden]),textarea:not(:disabled)')].filter(el=>el.getClientRects().length);
  const first=items[0],last=items[items.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }
});
$('saveBtn').onclick=()=>transaction($('saveBtn'),async()=>{
 const title=$('eventName').value.trim(),note=$('eventNote').value.trim(),dates=[...modalDates];
 if(!title||!dates.length||dates.some(d=>!parseDate(d))){toast('请填写日期和日程标题');return}
 let next=events.map(e=>({...e}));
 if(editId){const e=next.find(x=>x.id===editId);if(!e){toast('此日程已不存在，请重新打开');return}Object.assign(e,{title,note})}
 else for(const date of dates)next.push({id:String(Date.now())+Math.random().toString(16).slice(2)+date,date,title,note,createdAt:Date.now()});
 if(await saveEvents(next)){selected=dates[0];view=monthOf(parseDate(selected));multiMode=false;multiDates=[];render();forceClose('modalWrap');toast(dates.length>1?`已添加 ${dates.length} 个日期的日程`:'日程已保存')}
});
$('themeBtn').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark'};
$('dismissRemind').onclick=()=>{$('remindWrap').classList.remove('show')};
async function checkDailyReminders(){
 const realToday=dateKey(new Date()),due=events.filter(e=>e.date===realToday);if(!due.length||blocked.has(REMIND_KEY))return;
 let last='',unreadable=false,damaged=false;
 try{const value=await window.rain?.storage?.get?.(REMIND_KEY);if(value!=null){if(typeof value!=='string'||(value!==''&&!parseDate(value)))damaged=true;else last=value}}catch{unreadable=true}
 try{const raw=localStorage.getItem(REMIND_KEY);if(raw!==null){if(raw!==''&&!parseDate(raw))damaged=true;else if(!last)last=raw}}catch{unreadable=true}
 if(damaged||unreadable){blocked.add(REMIND_KEY);showCalendarStorageWarning();toast('今日提醒标记无法安全读取，已暂停写入。');return}
 if(last===realToday)return;
 let saved=false;
 try{if(window.rain?.storage?.set){const result=await window.rain.storage.set(REMIND_KEY,realToday);if(result!==false)saved=true}}catch{}
 try{localStorage.setItem(REMIND_KEY,realToday);saved=true}catch{}
 if(!saved){toast('今日提醒标记保存失败，本次不重复写入。');return}
 const p=node('p','',due.map(e=>`• ${e.title}${e.note?'：'+e.note:''}`).join('\\n'));p.style.whiteSpace='pre-wrap';$('remindText').replaceChildren(p);$('remindWrap').classList.add('show');
}
function refreshRealDate(){
 const real=dateKey(new Date());if(real===today)return;const old=today;today=real;
 if(!prefs.manualDate&&selected===old){selected=real;view=monthOf(new Date())}render();checkDailyReminders();
}
async function init(){
 try{if(window.rain?.theme)document.documentElement.dataset.theme=window.rain.theme();window.rain?.onTheme?.(t=>document.documentElement.dataset.theme=t)}catch{}
 events=await readData(EVENT_KEY,validEvents,[]);prefs=normalizePrefs(await readData(PREF_KEY,validPrefs,defaults()));
 if(prefs.manualDate){selected=prefs.manualDate;view=monthOf(parseDate(selected))}
 render();await checkDailyReminders();document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshRealDate()});setInterval(refreshRealDate,30000);
 document.documentElement.dataset.calendarReady='true';
}
init().catch(e=>{console.error(e);toast('日历初始化失败，请刷新页面重试。')});
})();
