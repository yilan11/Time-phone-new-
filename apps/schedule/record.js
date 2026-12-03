/* Timetable record contract: pure validation, no storage or UI. Keep the deployed v1 acceptance rules. */
(()=>{'use strict';
const key='snowfall-app-timetable-v1',version=1;
const TIME=/^([01]\d|2[0-3]):[0-5]\d$/;
const isTime=value=>typeof value==='string'&&TIME.test(value);
function validSettings(s){return Array.isArray(s)&&s.length===7&&s.every(day=>Array.isArray(day)&&day.length>=1&&day.length<=20&&day.every(t=>t&&typeof t==='object'&&isTime(t.start)&&isTime(t.end)))}
function validCourse(c){return c&&typeof c==='object'&&typeof c.name==='string'&&Number.isInteger(c.day)&&c.day>=0&&c.day<=6&&Number.isInteger(c.period)&&c.period>=0&&(c.periodEnd===undefined||(Number.isInteger(c.periodEnd)&&c.periodEnd>=c.period))&&(c.id===undefined||typeof c.id==='string'||typeof c.id==='number')}
function validShape(o){return o&&typeof o==='object'&&!Array.isArray(o)&&Array.isArray(o.courses)&&o.courses.every(validCourse)&&validSettings(o.settings)}
function validRecord(o){return Boolean(validShape(o)&&(o.version===undefined||o.version===version))}
window.snowfallTimetableRecord=Object.freeze({key,version,isTime,validSettings,validCourse,validRecord});
})();
