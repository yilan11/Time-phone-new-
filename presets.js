/* 雪落机 · 预设（你自己写的全局提示词）
   一套预设里有多条提示词，每条：名字、内容、开关、位置（开头 / 结尾）、用在哪（通讯 / 相遇 / 小剧场）、绑定（所有角色或某几个角色）。
   开头：放在系统提示最前面（文风、视角、规则）。结尾：放在聊天记录后面，离回复最近，适合短提醒。
   可以有多套预设并切换，可导入导出（兼容酒馆预设 JSON 里的普通提示词）。数据：snowfall-presets-v1。 */
(function(){
const KEY='snowfall-presets-v1';
const $=id=>document.getElementById(id);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const SCOPES=[['comm','通讯'],['enc','相遇'],['theater','小剧场']];
const sample=()=>({id:uid(),name:'默认预设',entries:[
  {id:uid(),name:'回复风格（示例）',content:'用自然的口语中文回复，像真实聊天一样，一次 1–3 句。不要用括号描写动作，除非用户也这么写。',on:false,pos:'top',scope:['comm'],roles:[]},
  {id:uid(),name:'不替用户说话（示例）',content:'不要替用户决定行动、台词和想法，只写你自己的部分。',on:false,pos:'top',scope:['comm','enc','theater'],roles:[]},
  {id:uid(),name:'结尾短提醒（示例）',content:'记得保持角色的语气，回复简短。',on:false,pos:'bottom',scope:['comm'],roles:[]}]});
let db={current:'',sets:[]};
try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&Array.isArray(v.sets))db=v}catch{}
if(!db.sets.length){const s=sample();db={current:s.id,sets:[s]}}
if(!db.sets.some(s=>s.id===db.current))db.current=db.sets[0].id;
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{alert('预设保存失败：存储空间不足。');return false}}
const curSet=()=>db.sets.find(s=>s.id===db.current)||db.sets[0];
const roles=()=>{try{return (window.comm&&window.comm.contacts||[]).filter(c=>!c.group).map(c=>({id:c.id,name:c.name}))}catch{return[]}};

/* ---------- 给 AI 用 ---------- */
function pick(pos,scope,roleId){const s=curSet();if(!s)return[];return s.entries.filter(e=>e.on&&e.pos===pos&&String(e.content||'').trim()&&(e.scope||[]).includes(scope)&&(!(e.roles||[]).length||(roleId&&e.roles.includes(roleId))))}
function top(scope,roleId){const l=pick('top',scope,roleId);return l.length?l.map(e=>String(e.content).trim()).join('\n\n')+'\n\n':''}
function tail(scope,roleId){const l=pick('bottom',scope,roleId);return l.length?[{role:'system',content:l.map(e=>String(e.content).trim()).join('\n\n')}]:[]}
function tailText(scope,roleId){const l=pick('bottom',scope,roleId);return l.map(e=>String(e.content).trim()).join('\n\n')}

/* ---------- 导入导出 ---------- */
function exportSet(){const s=curSet();const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'xueluo-preset',name:s.name,entries:s.entries.map(({name,content,on,pos,scope})=>({name,content,on,pos,scope}))},null,1)],{type:'application/json'}));a.download=`雪落机预设-${s.name}.json`;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
function fromJSON(j,fname){
  if(j&&j.type==='xueluo-preset'&&Array.isArray(j.entries))return {name:j.name||fname,entries:j.entries.map(e=>({id:uid(),name:String(e.name||'未命名').slice(0,40),content:String(e.content||'').slice(0,20000),on:e.on!==false,pos:e.pos==='bottom'?'bottom':'top',scope:Array.isArray(e.scope)&&e.scope.length?e.scope.filter(x=>SCOPES.some(s=>s[0]===x)):['comm','enc','theater'],roles:[]}))};
  // 酒馆（SillyTavern）预设：prompts 数组 + prompt_order
  if(j&&Array.isArray(j.prompts)){const order=Array.isArray(j.prompt_order)?(j.prompt_order.find(o=>Array.isArray(o.order))||{}).order||[]:[];const enabled=new Map(order.map(o=>[o.identifier,o.enabled!==false]));
    const markers=new Set(['chatHistory','worldInfoBefore','worldInfoAfter','charDescription','charPersonality','scenario','personaDescription','dialogueExamples']);
    const ids=order.length?order.map(o=>o.identifier):j.prompts.map(p=>p.identifier);let afterHistory=false;const out=[];
    for(const id of ids){if(id==='chatHistory'){afterHistory=true;continue}const p=j.prompts.find(x=>x.identifier===id);if(!p||p.marker||markers.has(id)||!String(p.content||'').trim())continue;
      out.push({id:uid(),name:String(p.name||id).slice(0,40),content:String(p.content).slice(0,20000),on:enabled.has(id)?enabled.get(id):p.enabled!==false,pos:afterHistory||p.injection_position===1?'bottom':'top',scope:['comm','enc','theater'],roles:[]})}
    return {name:fname,entries:out}}
  throw Error('看不懂这个文件：需要雪落机预设或酒馆预设 JSON。')}
async function importFile(f){const j=JSON.parse(await f.text());const r=fromJSON(j,f.name.replace(/\.json$/i,'').slice(0,30)||'导入的预设');if(!r.entries.length)throw Error('里面没有可用的提示词');const s={id:uid(),name:r.name,entries:r.entries};db.sets.push(s);db.current=s.id;save();return s}

/* ---------- 界面 ---------- */
let editing=null;
function sc(){return $('app-presets')}
function build(){const s=sc();if(!s||s.dataset.built)return;s.dataset.built='1';
  s.innerHTML='<header><button class="back" aria-label="返回">‹</button><b>预设</b><button type="button" class="header-action ps-add">＋ 提示词</button></header><div class="wb-body" id="psBody"></div>';
  s.querySelector('.back').onclick=()=>{if(editing){editing=null;render()}else if(typeof go==='function')go('home')};
  s.querySelector('.ps-add').onclick=()=>{const e={id:uid(),name:'',content:'',on:true,pos:'top',scope:['comm','enc','theater'],roles:[]};curSet().entries.push(e);save();editing=e.id;render()};
}
function render(){build();const b=$('psBody');if(!b)return;b.replaceChildren();sc().querySelector('.ps-add').hidden=!!editing;const head=sc().querySelector('header b');
  if(editing)return renderEdit(b,head);head.textContent='预设';const set=curSet();
  b.append(el('p','wb-tip','这里写的提示词会加到所有角色的对话里（可以只给某几个角色）。「开头」放在最前面，适合文风、视角和规则；「结尾」放在聊天记录后面，离回复最近，适合一句短提醒。'));
  // 整套预设
  const card=el('div','wd-card-flat');card.append(el('div','mem-h','当前预设（可切换）'));const sel=el('select','wd-select');db.sets.forEach(s=>{const o=el('option','',s.name+' · '+s.entries.filter(e=>e.on).length+'/'+s.entries.length+' 条开启');o.value=s.id;sel.append(o)});sel.value=db.current;sel.onchange=()=>{db.current=sel.value;save();render()};card.append(sel);
  const r=el('div','wd-row ps-actions');const mk=(t,fn)=>{const x=el('button','wb-btn ghost mem-small',t);x.type='button';x.onclick=fn;r.append(x);return x};
  mk('新建一套',()=>{const n=prompt('预设名字（留空用默认名字）','');if(n===null)return;const s={id:uid(),name:(n.trim()||'预设 '+(db.sets.length+1)).slice(0,30),entries:[]};db.sets.push(s);db.current=s.id;save();render()});
  mk('复制这套',()=>{const s=JSON.parse(JSON.stringify(set));s.id=uid();s.name=(set.name+' 副本').slice(0,30);s.entries.forEach(e=>e.id=uid());db.sets.push(s);db.current=s.id;save();render()});
  mk('改名',()=>{const n=prompt('新名字',set.name);if(n&&n.trim()){set.name=n.trim().slice(0,30);save();render()}});
  mk('删除',()=>{if(db.sets.length<2){alert('至少要留一套预设。');return}if(!confirm(`删除预设「${set.name}」？`))return;db.sets=db.sets.filter(s=>s!==set);db.current=db.sets[0].id;save();render()});
  const lab=el('label','wb-btn ghost mem-small wd-file','导入');const fi=el('input');fi.type='file';fi.accept='.json,application/json';lab.append(fi);fi.onchange=async()=>{const f=fi.files[0];fi.value='';if(!f)return;try{const s=await importFile(f);alert(`导入了「${s.name}」，共 ${s.entries.length} 条，已切换到它。`);render()}catch(e){alert('导入失败：'+(e.message||e))}};r.append(lab);
  mk('导出',exportSet);card.append(r);b.append(card);
  // 条目列表
  ['top','bottom'].forEach(pos=>{const list=set.entries.filter(e=>e.pos===pos);b.append(el('div','mem-h ps-sec',pos==='top'?'开头（系统提示最前面）':'结尾（聊天记录后面）'));
    if(!list.length){b.append(el('p','wb-tip ps-empty','还没有。点右上角「＋ 提示词」。'));return}
    list.forEach(e=>{const row=el('div','ps-item'+(e.on?'':' is-off'));const main=el('button','ps-main');main.type='button';
      main.append(el('b','',e.name||'未命名'),el('small','',(e.scope||[]).map(k=>(SCOPES.find(s=>s[0]===k)||[])[1]).filter(Boolean).join('、')+(e.roles&&e.roles.length?' · 只给 '+e.roles.length+' 个角色':' · 所有角色')),el('span','ps-preview',String(e.content||'').slice(0,60)));
      main.onclick=()=>{editing=e.id;render()};
      const sw=el('input','cs-switch');sw.type='checkbox';sw.checked=!!e.on;sw.setAttribute('aria-label','开关');sw.onchange=()=>{e.on=sw.checked;save();row.classList.toggle('is-off',!e.on)};
      const arrows=el('span','ps-arrows');const up=el('button','ps-arrow','↑'),dn=el('button','ps-arrow','↓');up.type=dn.type='button';up.setAttribute('aria-label','上移');dn.setAttribute('aria-label','下移');
      const move=d=>{const arr=set.entries;const i=arr.indexOf(e);let j=i+d;while(j>=0&&j<arr.length&&arr[j].pos!==e.pos)j+=d;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];save();render()};up.onclick=()=>move(-1);dn.onclick=()=>move(1);arrows.append(up,dn);
      row.append(main,arrows,sw);b.append(row)})});
  b.append(el('p','wb-tip','发给 AI 的顺序：预设开头 → 角色人设 → 面具（你的设定）→ 世界书 → 记忆 / 衣柜 / 时间 → 聊天记录 → 预设结尾。'));
}
function renderEdit(b,head){const set=curSet();const e=set.entries.find(x=>x.id===editing);if(!e){editing=null;return render()}head.textContent=e.name||'提示词';
  const c=el('div','wd-card-flat');c.append(el('div','mem-h','名字'));const nm=el('input','mem-input');nm.maxLength=40;nm.placeholder='比如：文风、第三人称叙述';nm.value=e.name||'';nm.oninput=()=>{e.name=nm.value;save()};c.append(nm);
  c.append(el('div','mem-h wd-gap','内容'));const ct=el('textarea','mem-input');ct.rows=8;ct.maxLength=20000;ct.placeholder='写给 AI 的话。可以用 {{char}} 代表角色名、{{user}} 代表你的名字。';ct.value=e.content||'';ct.oninput=()=>{e.content=ct.value;save()};c.append(ct);b.append(c);
  const p=el('div','wd-card-flat');p.append(el('div','mem-h','位置'));const tabs=el('div','wb-tabs');[['top','开头'],['bottom','结尾']].forEach(([k,n])=>{const t=el('button',e.pos===k?'on':'',n);t.type='button';t.onclick=()=>{e.pos=k;save();render()};tabs.append(t)});p.append(tabs);
  p.append(el('div','mem-h wd-gap','用在哪'));SCOPES.forEach(([k,n])=>{const l=el('label','wd-check');const i=el('input');i.type='checkbox';i.checked=(e.scope||[]).includes(k);i.onchange=()=>{e.scope=(e.scope||[]).filter(x=>x!==k);if(i.checked)e.scope.push(k);save()};l.append(i,el('span','',n));p.append(l)});
  p.append(el('div','mem-h wd-gap','给哪些角色（都不勾 = 所有角色）'));const rs=roles();if(!rs.length)p.append(el('p','wb-tip','通讯里还没有角色。'));
  rs.forEach(r=>{const l=el('label','wd-check');const i=el('input');i.type='checkbox';i.checked=(e.roles||[]).includes(r.id);i.onchange=()=>{e.roles=(e.roles||[]).filter(x=>x!==r.id);if(i.checked)e.roles.push(r.id);save()};l.append(i,el('span','',r.name));p.append(l)});
  p.append(el('p','wb-tip','相遇的故事角色不在通讯里，绑定了角色的提示词不会用到相遇。'));b.append(p);
  const act=el('div','wd-row');const ok=el('button','wb-btn','完成');ok.type='button';ok.onclick=()=>{if(!String(e.name||'').trim())e.name='未命名';save();editing=null;render()};
  const del=el('button','wb-btn ghost','删除这条');del.type='button';del.onclick=()=>{if(!confirm('删除这条提示词？'))return;set.entries=set.entries.filter(x=>x!==e);save();editing=null;render()};act.append(ok,del);b.append(act)}
// {{char}} / {{user}} 替换
function fill(text,roleId){let name='角色';try{name=(comm.contacts.find(c=>c.id===roleId)||{}).name||name}catch{}let me='我';try{me=comm.profile.name||me}catch{}return String(text).replace(/\{\{char\}\}/gi,name).replace(/\{\{user\}\}/gi,me)}
window.snowPresets={top:(s,r)=>fill(top(s,r),r),tail:(s,r)=>tail(s,r).map(m=>({...m,content:fill(m.content,r)})),tailText:(s,r)=>fill(tailText(s,r),r)};
if(/[?&]preview=/.test(location.search))return;
const watch=()=>{const s=sc();if(!s)return;build();new MutationObserver(()=>{if(s.classList.contains('active')&&!editing)render()}).observe(s,{attributes:true,attributeFilter:['class']})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
