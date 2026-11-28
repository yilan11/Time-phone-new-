/* 雪落机 · 聊天右上角「⋯」菜单 + 角色消息翻译
   ⋯ 里有：编辑资料、翻译（开关 + 目标语言，支持粤语）、翻译最近 10 条。
   打开翻译后，角色的新回复会自动在气泡下面显示译文。默认用副文字 API，没填用主文字 API。
   每个角色单独设置，存在通讯联系人的 tr 字段里。 */
(function(){
if(/[?&]preview=/.test(location.search))return;
const $=id=>document.getElementById(id);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const LANGS=['简体中文','繁體中文','粤语（广东话口语）','English','日本語','한국어','Français','Deutsch','Español','Русский','ภาษาไทย','Tiếng Việt'];
const contact=()=>{try{return comm.contacts.find(c=>c.id===activeContact)}catch{return null}};
const busy=new Set();
async function translate(text,lang){
  const c=window.snowSubApi?window.snowSubApi():null;
  if(!c||!c.enabled||!c.base||!c.key||!c.model)throw Error('还没连接 API（设置 → 副文字 API 或 文字 API）');
  const endpoint=c.base.endsWith('/chat/completions')?c.base:c.base.replace(/\/+$/,'')+'/chat/completions';
  const extra=/粤语/.test(lang)?'用地道的粤语口语书面写法（例如：唔、係、嘅、咗、佢、冇、啲），不要用普通话。':'';
  const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),60000);
  try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},body:JSON.stringify({model:c.model,stream:false,messages:[{role:'system',content:'你是翻译。只输出译文，不解释，保留原文的语气、表情符号和换行。'},{role:'user',content:`翻译成${lang}。${extra}\n\n${text}`}]}),signal:ctl.signal,credentials:'omit'});
    if(!r.ok)throw Error('接口返回 HTTP '+r.status);const j=await r.json();const out=j?.choices?.[0]?.message?.content;if(!out||!out.trim())throw Error('没有返回译文');return out.trim()}
  finally{clearTimeout(t)}
}
async function translateMsg(c,m){
  if(!c||!m||m.mine||!c.tr||!c.tr.on)return;const key=c.id+':'+m.time;if(busy.has(key))return;busy.add(key);
  try{m.tr=await translate(m.text,c.tr.lang||'简体中文');m.trLang=c.tr.lang;if(typeof commPersist==='function')commPersist();if(typeof save==='function')save();if(c.id===activeContact)renderMessages()}
  catch(e){if(window.snowLog)window.snowLog('翻译',e.message||String(e))}finally{busy.delete(key)}
}
// 角色发来新消息时自动翻译
const origMessage=message;
message=function(text,mine){origMessage(text,mine);if(!mine&&!String(text).startsWith('【演示回复】')){const c=contact();const m=state.messages.at(-1);if(c&&c.tr&&c.tr.on)translateMsg(c,m)}};
// 气泡下面显示译文
const origRender=renderMessages;
renderMessages=function(){origRender();const c=contact();const box=$('messages');if(!box)return;const bubbles=box.querySelectorAll(':scope>.bubble');
  state.messages.forEach((m,i)=>{const b=bubbles[i];if(!b||!m.tr||m.mine||(c&&c.tr&&c.tr.hide))return;const t=el('div','bubble-tr',m.tr);const small=b.querySelector('small');b.insertBefore(t,small||null)})};
// 右上角 ⋯
function menu(){
  const c=contact();if(!c)return;const sc=$('chat');sc.querySelector('.chat-sheet')?.remove();
  const sheet=el('div','chat-sheet');const p=el('div','chat-sheet-panel');sheet.append(p);
  p.append(el('b','chat-sheet-title',c.name));
  const edit=el('button','chat-sheet-row','编辑资料');edit.type='button';edit.onclick=()=>{sheet.remove();commEditRole(c)};if(c.group)edit.disabled=true;p.append(edit);
  const mem=el('button','chat-sheet-row','查看 ta 的记忆');mem.type='button';mem.onclick=()=>{sheet.remove();if(window.snowMemory)window.snowMemory.open(c.id)};p.append(mem);
  const trBox=el('div','chat-sheet-group');const row=el('label','chat-sheet-row chat-switch');row.append(el('span','','翻译 ta 的消息'));const sw=el('input');sw.type='checkbox';sw.checked=!!(c.tr&&c.tr.on);row.append(sw);trBox.append(row);
  const langRow=el('label','chat-sheet-row');langRow.append(el('span','','翻译成'));const sel=el('select','chat-sheet-select');LANGS.forEach(l=>{const o=el('option','',l);o.value=l;sel.append(o)});const other=el('option','','其他语言…');other.value='__other';sel.append(other);
  const cur=(c.tr&&c.tr.lang)||'简体中文';if(!LANGS.includes(cur)){const o=el('option','',cur);o.value=cur;sel.insertBefore(o,other)}sel.value=cur;langRow.append(sel);trBox.append(langRow);
  const hideRow=el('label','chat-sheet-row chat-switch');hideRow.append(el('span','','暂时隐藏译文'));const hide=el('input');hide.type='checkbox';hide.checked=!!(c.tr&&c.tr.hide);hideRow.append(hide);trBox.append(hideRow);
  const recent=el('button','chat-sheet-row','翻译最近 10 条');recent.type='button';trBox.append(recent);
  const tip=el('p','chat-sheet-tip','打开后，ta 的新消息会自动翻译，译文显示在气泡下面。默认用副文字 API。');trBox.append(tip);
  p.append(trBox);
  const persist=()=>{c.tr={on:sw.checked,lang:sel.value,hide:hide.checked};commPersist();renderMessages()};
  sw.onchange=persist;hide.onchange=persist;
  sel.onchange=()=>{if(sel.value==='__other'){const v=prompt('翻译成什么语言？比如：闽南语、四川话、意大利语');if(v&&v.trim()){const o=el('option','',v.trim().slice(0,20));o.value=v.trim().slice(0,20);sel.insertBefore(o,other);sel.value=o.value}else sel.value=(c.tr&&c.tr.lang)||'简体中文'}persist()};
  recent.onclick=async()=>{if(!sw.checked){sw.checked=true;persist()}recent.disabled=true;tip.textContent='正在翻译…';const list=state.messages.filter(m=>!m.mine&&!String(m.text).startsWith('【演示回复】')).slice(-10).filter(m=>!m.tr||m.trLang!==sel.value);
    try{for(const m of list){m.tr=await translate(m.text,sel.value);m.trLang=sel.value}commPersist();save();renderMessages();tip.textContent=list.length?`翻译好了 ${list.length} 条。`:'最近的消息都已经翻译过了。'}catch(e){tip.textContent='翻译失败：'+(e.message||e)}recent.disabled=false};
  const close=el('button','chat-sheet-row chat-sheet-close','关闭');close.type='button';close.onclick=()=>sheet.remove();p.append(close);
  sheet.onclick=e=>{if(e.target===sheet)sheet.remove()};sc.append(sheet);
}
function init(){const b=$('chatEditRole');if(!b)return;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>';b.setAttribute('aria-label','更多：资料、翻译');b.classList.add('chat-more');b.onclick=menu}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.snowTranslate=translate;
})();
