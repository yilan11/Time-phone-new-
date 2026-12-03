/* 雪落机 · 课程表小组件：只读 snowfall-app-timetable-v1（由 schedule.js 拥有），显示今天还没上完的课。
   不写任何存储；数据读不懂时只提示去课程表查看。轻点（桌面上、非编辑模式）打开课程表 App。 */
(function(){
'use strict';
const {key:KEY,isTime,validRecord}=window.snowfallTimetableRecord,WD=['一','二','三','四','五','六','日'];
const h=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
function read(){
  let raw;try{raw=localStorage.getItem(KEY)}catch{return {bad:true}}
  if(raw===null)return {courses:[],settings:null};
  try{const o=JSON.parse(raw);if(!validRecord(o))return {bad:true};return {courses:o.courses,settings:o.settings}}
  catch{return {bad:true}}
}
function today(){
  const r=read();if(r.bad)return r;
  const now=new Date(),d=(now.getDay()+6)%7,mins=now.getHours()*60+now.getMinutes(),toM=s=>{const [a,b]=s.split(':').map(Number);return a*60+b};
  const day=Array.isArray(r.settings?.[d])?r.settings[d]:[];
  const list=r.courses.filter(c=>c&&c.day===d&&Number.isInteger(c.period)&&typeof c.name==='string'&&c.name).map(c=>{
    const pe=Number.isInteger(c.periodEnd)?c.periodEnd:c.period;
    const start=isTime(c.start||'')?c.start:(isTime(day[c.period]?.start||'')?day[c.period].start:'');
    const end=isTime(c.end||'')?c.end:(isTime(day[pe]?.end||'')?day[pe].end:'');
    return {name:c.name,room:typeof c.room==='string'?c.room:'',start,end}}).filter(c=>c.start).sort((a,b)=>a.start.localeCompare(b.start));
  return {d,all:list.length,left:list.filter(c=>!c.end||toM(c.end)>mins),now:list.find(c=>c.end&&toM(c.start)<=mins&&toM(c.end)>mins)};
}
// Desktop items and editor previews already own their DOM nodes. Only refresh
// attached instances; a weak association cannot retain discarded previews.
const draws=new WeakMap();
function redraw(){
  for(const node of document.querySelectorAll('.tt-w')){
    const draw=draws.get(node);
    if(draw)try{draw()}catch{}
  }
}
function create(){
  const node=h('div','ins-w tt-w');
  const head=h('div','ins-w-head');const title=h('span','ins-w-title','课程表');const wd=h('span','ins-w-count');head.append(title,wd);
  const list=h('ul','tt-w-list');node.append(head,list);
  node.addEventListener('click',e=>{if(!node.closest('#home')||document.getElementById('home')?.classList.contains('desktop-editing'))return;if(e.target.closest('.desktop-widget-control'))return;try{if(typeof go==='function')go('app-schedule')}catch{}});
  const draw=()=>{const t=today();list.replaceChildren();
    if(t.bad){wd.textContent='';list.append(h('li','tt-w-empty','课程表数据需要检查，打开课程表看看'));return}
    wd.textContent='周'+WD[t.d];
    if(!t.all){list.append(h('li','tt-w-empty','今天没有课'));return}
    if(!t.left.length){list.append(h('li','tt-w-empty','今天的课都上完啦'));return}
    t.left.slice(0,3).forEach(c=>{const li=h('li','tt-w-item'+(c===t.now?' is-now':''));const tm=h('span','tt-w-time',c.start);const nm=h('span','tt-w-name',c.name);li.append(tm,nm);if(c.room)li.append(h('span','tt-w-room',c.room));list.append(li)});
    if(t.left.length>3)list.append(h('li','tt-w-more',`还有 ${t.left.length-3} 节`))};
  draws.set(node,draw);draw();return {node,draw};
}
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)redraw()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)redraw()});
setInterval(redraw,60000);
window.snowScheduleWidget={create,refresh:redraw};
})();
