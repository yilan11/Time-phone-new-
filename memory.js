/* 雪落机 · 记忆
   每个角色一本记忆，分四层：
   1. 核心：关系、称呼、重要约定，很少改，每次都带上。
   2. 记住的事：一条一句，长期保留；可以手动加，也可以让 AI 从聊天里整理。置顶的优先带上。
   3. 书签：一句话「现在聊到哪了」。
   4. 近况：最近在别的 App（通讯 / 小剧场）发生了什么，只保留几条、12 小时内的，换地方时让角色接得上。
   另外按手机真实时间告诉角色现在几点、隔了多久没聊。
   数据：snowfall-memory-v1。所有内容只存在本机浏览器。 */
(function(){
const KEY='snowfall-memory-v1';
const $=id=>document.getElementById(id);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const EVENT_TTL=12*3600e3,MAX_EVENTS=8,MAX_MEMS=200;
let db={roles:{},settings:{auto:true,every:20}},storageReadable=true;
try{
  const raw=localStorage.getItem(KEY);
  if(raw!==null){
    const v=JSON.parse(raw);
    if(!v||typeof v!=='object'||Array.isArray(v)||
       !v.roles||typeof v.roles!=='object'||Array.isArray(v.roles)||
       (v.settings!==undefined&&(!v.settings||typeof v.settings!=='object'||Array.isArray(v.settings)))||
       Object.values(v.roles).some(r=>!r||typeof r!=='object'||Array.isArray(r)||
         (r.mems!==undefined&&!Array.isArray(r.mems))||
         (r.events!==undefined&&!Array.isArray(r.events))))throw new Error('invalid memory storage');
    db={roles:v.roles,settings:Object.assign({auto:true,every:20},v.settings||{})};
  }
}catch{storageReadable=false}
function save(){if(!storageReadable){alert('原始记忆数据无法读取，已暂停保存以保护旧数据。请先导出备份，再修复或明确重置这份数据。');return false}try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{alert('记忆保存失败：浏览器存储空间不足。');return false}}
function R(id){if(!db.roles[id])db.roles[id]={core:'',mems:[],bookmark:{text:'',at:0},events:[],sumAt:0};const r=db.roles[id];r.mems=r.mems||[];r.events=r.events||[];r.bookmark=r.bookmark||{text:'',at:0};return r}
function roles(){try{const api=window.snowfallCommRead;if(!api)return[];return api.contacts().map(c=>({...c,messages:api.messages(c.id)}))}catch{return[]}}
const role=id=>roles().find(r=>r.id===id);

/* ---------- 时间感 ---------- */
function partOfDay(h){return h<5?'深夜':h<8?'清晨':h<11?'上午':h<13?'中午':h<17?'下午':h<19?'傍晚':h<23?'晚上':'深夜'}
const NOW=()=>window.snowTime?window.snowTime.now():new Date();
const AWARE=()=>!window.snowTime||window.snowTime.aware();
function nowText(){const d=NOW();const w='日一二三四五六'[d.getDay()];return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 星期${w} ${partOfDay(d.getHours())} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
function gapText(ms){const m=Math.round(ms/60000);if(m<60)return m+' 分钟';const h=Math.round(m/60);if(h<48)return h+' 小时';const dd=Math.round(h/24);if(dd<60)return dd+' 天';return Math.round(dd/30)+' 个月'}
function ago(t){if(!t)return'';const g=Date.now()-t;return g<60000?'刚刚':gapText(g)+'前'}

/* ---------- 给 AI 用 ---------- */
// where：'通讯' | '小剧场'；opt.prevAt：上一条聊天的时间（用来算隔了多久）
function inject(roleId,where,opt={}){
  if(!roleId)return'';
  const r=db.roles[roleId];let out='';
  if(r){
    const parts=[];
    if(String(r.core||'').trim())parts.push('核心（关系与约定）：'+String(r.core).trim().slice(0,1200));
    const mems=r.mems.filter(m=>m.text&&m.on!==false).slice().sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||(b.at||0)-(a.at||0));
    let ml='',n=0;for(const m of mems){const line='\n· '+m.text.trim();if(ml.length+line.length>2000)break;ml+=line;n++}
    if(n)parts.push('你记得的事：'+ml);
    if(r.bookmark&&r.bookmark.text)parts.push('你们上次聊到：'+r.bookmark.text+(r.bookmark.at?`（${ago(r.bookmark.at)}）`:''));
    const ev=r.events.filter(e=>e.where!==where&&Date.now()-e.at<EVENT_TTL).slice(-4);
    if(ev.length){let t='',lim=600;for(const e of ev.slice().reverse()){const line=`\n· ${ago(e.at)}在「${e.where}」：${e.text}`;if(t.length+line.length>lim)break;t=line+t}if(t)parts.push('刚才在别处发生的事（自然地接上，不要复述这段说明）：'+t)}
    if(parts.length)out+='\n\n【角色记忆，自然地体现在言行里，不要逐条复述】\n'+parts.join('\n');
  }
  let time='\n\n【时间】现在是 '+nowText()+'。';
  if(opt.prevAt&&AWARE()){const g=Date.now()-opt.prevAt;if(g>6*3600e3)time+=`距离你们上一条消息已经过去 ${gapText(g)}，可以自然地回应这段空白。`;}
  return out+time;
}
// 记一条「在某处发生了什么」，给其他 App 接续用
function note(roleId,where,text){
  if(!storageReadable||!roleId||!text)return;const r=R(roleId);
  r.events.push({where,text:String(text).replace(/\s+/g,' ').slice(0,220),at:Date.now()});
  r.events=r.events.filter(e=>Date.now()-e.at<EVENT_TTL*2).slice(-MAX_EVENTS);save();
}
// 通讯聊完一轮后调用：记近况，够数了自动整理
function after(roleId,where,messages){
  if(!storageReadable||!roleId||!Array.isArray(messages))return;
  const last=messages.slice(-2);const mine=last.find(m=>m.mine),ai=last.find(m=>!m.mine);
  const me=(window.snowfallCommRead&&window.snowfallCommRead.profile().name)||'用户';
  if(mine||ai)note(roleId,where,(mine?me+'说「'+mine.text.slice(0,60)+'」':'')+(ai?(mine?'，':'')+'你回「'+ai.text.slice(0,80)+'」':''));
  const r=R(roleId);if(!db.settings.auto)return;
  const fresh=messages.filter(m=>(m.time||0)>(r.sumAt||0)&&!String(m.text||'').startsWith('【演示回复】')).length;
  if(fresh>=db.settings.every&&!busy[roleId])summarize(roleId).catch(e=>console.warn('记忆自动整理失败',e));
}

/* ---------- AI 整理 ---------- */
const busy={};
async function callAI(prompt){
  const c=window.snowSubApi?window.snowSubApi():window.snowApi?window.snowApi():null;
  if(!c||!c.enabled||!c.base||!c.model||!c.key)throw new Error('还没有连接文字 API（设置 → 文字 API 或 副文字 API）。');
  const endpoint=c.base.endsWith('/chat/completions')?c.base:c.base.replace(/\/+$/,'')+'/chat/completions';
  const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),120000);
  try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},body:JSON.stringify({model:c.model,messages:[{role:'system',content:'你是记忆整理助手，只输出 JSON。'},{role:'user',content:prompt}],stream:false}),signal:ctl.signal,credentials:'omit'});
    if(!r.ok)throw new Error('接口返回 HTTP '+r.status);const j=await r.json();return j?.choices?.[0]?.message?.content||''}
  catch(e){if(e.name==='AbortError')throw new Error('整理超时');throw e}finally{clearTimeout(t)}
}
async function summarize(roleId){
  if(!storageReadable)throw new Error('原始记忆数据无法读取，已暂停整理和保存以保护旧数据。请先导出备份并修复数据。');
  const ro=role(roleId);if(!ro)throw new Error('找不到这个角色');
  const r=R(roleId);busy[roleId]=true;
  try{
    const msgs=ro.messages.filter(m=>(m.time||0)>(r.sumAt||0)&&!String(m.text||'').startsWith('【演示回复】')).slice(-60);
    if(!msgs.length)return 0;
    const me=(window.snowfallCommRead&&window.snowfallCommRead.profile().name)||'我';
    const chat=msgs.map(m=>(m.mine?me:ro.name)+'：'+String(m.text).slice(0,300)).join('\n');
    const known=r.mems.slice(-40).map(m=>'· '+m.text).join('\n')||'（暂无）';
    const prompt=`下面是「${ro.name}」和「${me}」最近的聊天。请从「${ro.name}」的角度，提取以后值得长期记住的事：${me}的喜好、经历、计划、情绪变化、两人之间的约定和重要时刻。
要求：每条一句话、具体、不超过 40 字；不要记寒暄和一次性的小事；已经记住的不要重复；没有值得记的就给空数组。
再用一句话（不超过 30 字）写「现在聊到哪了」作为书签。
只输出 JSON：{"memories":["..."],"bookmark":"..."}

已经记住的：
${known}

聊天：
${chat}`;
    const txt=await callAI(prompt);
    const m=txt.match(/\{[\s\S]*\}/);if(!m)throw new Error('AI 没有按格式返回');
    let j;try{j=JSON.parse(m[0])}catch{throw new Error('AI 返回的格式不对')}
    const have=new Set(r.mems.map(x=>x.text.trim()));let added=0;
    (Array.isArray(j.memories)?j.memories:[]).forEach(s=>{s=String(s||'').trim().slice(0,120);if(s&&!have.has(s)){r.mems.push({id:uid(),text:s,at:Date.now(),src:'ai'});have.add(s);added++}});
    if(r.mems.length>MAX_MEMS){const pinned=r.mems.filter(x=>x.pin),rest=r.mems.filter(x=>!x.pin);r.mems=[...pinned,...rest.slice(-(MAX_MEMS-pinned.length))]}
    if(j.bookmark)r.bookmark={text:String(j.bookmark).slice(0,80),at:Date.now()};
    r.sumAt=msgs.at(-1).time||Date.now();save();if(cur===roleId)render();
    return added;
  }finally{busy[roleId]=false}
}

/* ---------- 界面 ---------- */
let cur=null;
function body(){return $('memBody')}
function build(){
  const sc=$('app-memory');if(!sc||sc.dataset.built)return;sc.dataset.built='1';
  sc.innerHTML='<header><button class="back" aria-label="返回">‹</button><b>记忆</b></header><div class="wb-body mem-body" id="memBody"></div>';
  sc.querySelector('.back').onclick=()=>{if(cur){cur=null;render()}else if(typeof go==='function')go('home')};
}
const real=m=>!String(m.text||'').startsWith('【演示回复】');
function counts(ro){const r=db.roles[ro.id];const all=(ro.messages||[]).filter(real);const at=r&&r.sumAt||0;return {todo:all.filter(m=>(m.time||0)>at).length,total:all.length}}
function avatarNode(ro){const a=el('span','mem-avatar');if(/^data:image\//.test(ro.avatar||'')){const i=el('img');i.src=ro.avatar;i.alt='';a.append(i)}else a.textContent=(ro.avatar&&ro.avatar.length<=2?ro.avatar:(ro.name||'?').slice(0,1));return a}
function render(){
  build();const b=body();if(!b)return;b.replaceChildren();
  if(!storageReadable)b.append(el('p','wb-tip','原始记忆数据无法读取，已暂停保存与自动整理以保护旧数据。请先到「设置 → 备份导入与导出」导出备份，再修复或明确重置这份数据。'));
  const head=$('app-memory').querySelector('header b');
  if(!cur){
    head.textContent='记忆';
    b.append(el('p','wb-tip','每个角色一本记忆。右边的数字是「还没整理的聊天层数 / 总聊天层数」，整理后前面的数字会归零。整理默认用副文字 API，没填就用主文字 API。'));
    const list=roles();if(!list.length)b.append(el('p','wb-empty','还没有角色。先去「通讯」添加一个吧。'));
    list.forEach(ro=>{const r=db.roles[ro.id];const card=el('button','wb-card mem-role');card.type='button';
      const txt=el('span','mem-role-text');txt.append(el('b','',ro.name),el('small','',r?`${r.mems.length} 条记忆`+(r.bookmark&&r.bookmark.text?' · '+r.bookmark.text:''):'还没有记忆'));
      const cn=counts(ro);const cnt=el('span','mem-count',cn.todo+'/'+cn.total);cnt.title='还没整理的聊天层数 / 总聊天层数';card.append(avatarNode(ro),txt,cnt,el('span','mem-chev','›'));card.onclick=()=>{cur=ro.id;render();b.scrollTop=0};b.append(card)});
    const set=el('div','wb-card');const row=el('div','mem-line');row.append(el('span','','聊天时自动整理记忆'));
    const sw=el('label','wb-switch');const i=el('input');i.type='checkbox';i.checked=!!db.settings.auto;i.setAttribute('aria-label','聊天时自动整理记忆');i.onchange=()=>{db.settings.auto=i.checked;save();render()};sw.append(i);row.append(sw);set.append(row);
    if(db.settings.auto){const r2=el('div','mem-line');r2.append(el('span','','每多少条新消息整理一次'));
      const wrap=el('span','mem-every');const inp=el('input','mem-num');inp.type='number';inp.min=2;inp.max=500;inp.step=1;inp.inputMode='numeric';inp.value=db.settings.every;
      const ok=()=>{let n=Math.round(+inp.value);if(!(n>=2))n=2;if(n>500)n=500;inp.value=n;db.settings.every=n;save()};inp.onchange=ok;inp.onblur=ok;
      wrap.append(inp,el('span','mem-unit','条'));r2.append(wrap);set.append(r2);
      const quick=el('div','mem-quick');[10,20,40,80].forEach(n=>{const q=el('button','mem-chip'+(+db.settings.every===n?' on':''),String(n));q.type='button';q.onclick=()=>{db.settings.every=n;save();render()};quick.append(q)});set.append(quick)}
    set.append(el('p','wb-tip','整理会调用你的文字 API，消耗少量 token。关掉后也可以在角色页手动整理。'));b.append(set);
    return;
  }
  const ro=role(cur);if(!ro){cur=null;render();return}
  const r=R(cur);head.textContent=ro.name+'的记忆';
  // 书签
  const bm=el('div','wb-card');bm.append(el('div','mem-h','书签 · 现在聊到哪了'));
  const bi=el('input','mem-input');bi.maxLength=80;bi.placeholder='比如：她说周末要去看海，还没定哪天';bi.value=r.bookmark.text||'';
  bi.onchange=()=>{r.bookmark={text:bi.value.trim(),at:Date.now()};save()};bm.append(bi);
  if(r.bookmark.at)bm.append(el('small','mem-meta','更新于 '+ago(r.bookmark.at)));b.append(bm);
  // 核心
  const core=el('div','wb-card');core.append(el('div','mem-h','核心 · 关系和约定'));
  const ct=el('textarea','mem-input');ct.rows=4;ct.maxLength=1200;ct.placeholder='很少改变的东西：你们是什么关系、怎么称呼对方、说好的事……';ct.value=r.core||'';ct.onchange=()=>{r.core=ct.value.trim();save()};core.append(ct);b.append(core);
  // 记住的事
  const mc=el('div','wb-card');const mh=el('div','mem-h-row');mh.append(el('div','mem-h',`记住的事 · ${r.mems.length}`));
  const add=el('button','wb-btn ghost mem-small','＋ 添加');add.type='button';add.onclick=()=>{const t=prompt('记住一件事（一句话）');if(t&&t.trim()){r.mems.push({id:uid(),text:t.trim().slice(0,120),at:Date.now(),src:'me'});save();render()}};mh.append(add);mc.append(mh);
  if(!r.mems.length)mc.append(el('p','wb-tip','还没有。可以手动添加，或者点下面「整理最近聊天」。'));
  r.mems.slice().sort((a,b2)=>(b2.pin?1:0)-(a.pin?1:0)||(b2.at||0)-(a.at||0)).forEach(m=>{
    const it=el('div','mem-item'+(m.pin?' is-pin':'')+(m.on===false?' is-off':''));
    const tx=el('div','mem-text',m.text);tx.contentEditable='plaintext-only';tx.spellcheck=false;
    tx.onblur=()=>{const v=tx.textContent.trim();if(!v){r.mems=r.mems.filter(x=>x!==m)}else m.text=v.slice(0,120);save();render()};
    const meta=el('div','mem-item-meta');meta.append(el('small','',(m.src==='ai'?'AI 整理 · ':'')+ago(m.at)));
    const pin=el('button','mem-act'+(m.pin?' on':''),m.pin?'已置顶':'置顶');pin.type='button';pin.onclick=()=>{m.pin=!m.pin;save();render()};
    const del=el('button','mem-act','删除');del.type='button';del.onclick=()=>{r.mems=r.mems.filter(x=>x!==m);save();render()};
    meta.append(pin,del);it.append(tx,meta);mc.append(it)});
  b.append(mc);
  const cn=counts(ro);b.append(el('p','wb-tip mem-progress',`还没整理 ${cn.todo} 层 / 总共 ${cn.total} 层聊天`));
  const sum=el('button','wb-btn mem-wide',busy[cur]?'正在整理…':'整理最近聊天');sum.type='button';sum.disabled=!!busy[cur];
  sum.onclick=async()=>{sum.disabled=true;sum.textContent='正在整理…';try{const n=await summarize(cur);alert(n?`新记住了 ${n} 件事。`:'没有新的值得记住的事（或者没有新聊天）。')}catch(e){alert('整理失败：'+(e.message||e));if(window.snowLog)window.snowLog('记忆',e.message||String(e))}render()};
  b.append(sum);
  // 近况
  const ec=el('div','wb-card');ec.append(el('div','mem-h','近况 · 最近在各个 App'));
  const evs=r.events.filter(e=>Date.now()-e.at<EVENT_TTL).slice().reverse();
  if(!evs.length)ec.append(el('p','wb-tip','12 小时内没有记录。你在通讯或小剧场和 ta 互动后，这里会出现，换个 App 时 ta 能接上。'));
  evs.forEach(e=>{const it=el('div','mem-ev');it.append(el('small','',`${ago(e.at)} · ${e.where}`),el('span','',e.text));ec.append(it)});
  if(evs.length){const clr=el('button','wb-btn ghost mem-small','清空近况');clr.type='button';clr.onclick=()=>{r.events=[];save();render()};ec.append(clr)}
  b.append(ec);
  const danger=el('button','wb-btn ghost mem-wide','清空 ta 的全部记忆');danger.type='button';
  danger.onclick=()=>{if(confirm(`确定清空${ro.name}的全部记忆吗？不能撤销。`)){delete db.roles[cur];save();render()}};b.append(danger);
}

window.snowMemory={inject,note,after,summarize,open(id){cur=id||null;render();if(typeof go==='function')go('app-memory')}};
document.addEventListener('click',e=>{const t=e.target.closest('[data-go="app-memory"]');if(t){cur=null;setTimeout(render,0)}},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render);else render();
const watch=()=>{const sc=$('app-memory');if(!sc)return;new MutationObserver(()=>{if(sc.classList.contains('active'))render()}).observe(sc,{attributes:true,attributeFilter:['class']})};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
