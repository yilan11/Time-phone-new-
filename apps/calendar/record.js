/* Calendar record contract: no DOM, I/O, mutation or normalization. Shared by both entrypoints and backup preflight. */
(()=>{
'use strict';
const makeDate=(y,m,d)=>{const v=new Date(0);v.setHours(12,0,0,0);v.setFullYear(y,m,d);return v};
const dateKey=d=>`${String(d.getFullYear()).padStart(4,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function parseDate(k){
 if(typeof k!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(k))return null;
 const [y,m,d]=k.split('-').map(Number),v=makeDate(y,m-1,d);
 return y>=1&&y<=9999&&dateKey(v)===k?v:null;
}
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
function validReminder(v){return typeof v==='string'&&(v===''||!!parseDate(v))}
window.snowfallCalendarRecord=Object.freeze({makeDate,dateKey,parseDate,validEvents,validPrefs,validReminder});
})();
