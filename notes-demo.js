/* 独立 HTML 试点：只读写本应用存储，不访问父页面或全局导航。 */
(()=>{
'use strict';
const KEY='snowfall-app-notes-demo-v1';
const form=document.getElementById('notes-form');
const title=document.getElementById('notes-title');
const body=document.getElementById('notes-body');
const status=document.getElementById('notes-status');
const count=document.getElementById('notes-count');
let readable=true,dirty=false;
function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
function updateCount(){count.textContent=Array.from(body.value).length+' 字';}
function savedMessage(time){message('已保存在本机 · '+new Date(time).toLocaleString('zh-CN'));}
try{
  const raw=localStorage.getItem(KEY);
  if(raw!==null){
    const data=JSON.parse(raw);
    if(!data||data.version!==1||typeof data.title!=='string'||typeof data.body!=='string'||data.title.length>120||data.body.length>50000||!Number.isFinite(data.updatedAt)||data.updatedAt<=0)throw Error('invalid notes');
    title.value=data.title;body.value=data.body;savedMessage(data.updatedAt);
  }else message('还没有备忘录，写下内容就会自动保存。');
}catch(error){
  readable=false;
  message('原记录无法读取，已停止写入以保护旧数据。请先到「设置 → 备份导入与导出」导出备份；本页不会覆盖原记录。',true);
  const reset=document.createElement('button');reset.type='button';reset.textContent='明确重置备忘录数据';reset.className='notes-reset-storage';
  reset.addEventListener('click',()=>{
    if(!confirm('这会删除本机保存的备忘录，且不可撤销。建议先导出备份。确定重置吗？'))return;
    try{localStorage.removeItem(KEY);readable=true;dirty=false;title.value='';body.value='';updateCount();message('备忘录数据已明确重置，可以重新开始。');reset.remove();}
    catch{message('重置失败：浏览器未能删除原记录。',true);}
  });
  status.append(document.createTextNode(' '),reset);
}
function save(){
  if(!readable){message('未保存：原记录读取异常，已保护原数据。请复制当前文字到其他地方备份。',true);return false;}
  const now=Date.now();
  try{
    localStorage.setItem(KEY,JSON.stringify({version:1,title:title.value,body:body.value,updatedAt:now}));
    dirty=false;savedMessage(now);return true;
  }catch(error){message('保存失败：本机存储不可用或已满。当前文字仍在页面中，请先复制备份，不要关闭或刷新。',true);return false;}
}
form.addEventListener('input',()=>{dirty=true;updateCount();save();});
form.addEventListener('submit',event=>{event.preventDefault();save();});
window.addEventListener('pagehide',()=>{if(dirty)save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)save();});
updateCount();
})();
