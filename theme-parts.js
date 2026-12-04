/* 雪落机 · 分区 CSS（桌面 / 通讯 / 相遇）
   每个美化页：最上面嵌入实时预览 → 整套预设（可切换、改名）→ 导入导出 → 总 CSS + AI 分类 → 各分区 CSS。
   只写「属性: 值;」。改了先在预览里看，点保存才应用。AI 分类默认用副文字 API，没填用主文字 API。
   数据：snowfall-desktop-parts-v1 / snowfall-comm-parts-v1 / snowfall-encounter-parts-v1，整套预设 snowfall-theme-sets-v1。 */
(function(){
const $=id=>document.getElementById(id);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const isPreview=/[?&]preview=(desk|comm|enc)\b/.test(location.search);
const GROUPS={
 desk:{key:'snowfall-desktop-parts-v1',name:'桌面',pane:'themeDesktop',parts:[
  {id:'status',name:'状态栏',sel:'.phone>.status',tip:'屏幕最上面一行的时间和信号',ex:'color: #6b5b7b; font-size: 12px; letter-spacing: 1px;'},
  {id:'clock',name:'桌面时钟',sel:'#home .home-top',tip:'大时钟和日期',ex:'color: #3e3655; text-shadow: 0 2px 8px rgba(0,0,0,.08);'},
  {id:'card',name:'标题卡片',sel:'#home .widget',tip:'写着桌面标题和小字的卡片',ex:'background: rgba(255,255,255,.6); border-radius: 22px;'},
  {id:'icons',name:'App 图标底板',sel:'#home .desktop-app>span:first-child',tip:'所有 App 图标的方块。单独设置过的 App 图标优先',ex:'border-radius: 16px; box-shadow: 0 4px 12px rgba(0,0,0,.08);'},
  {id:'labels',name:'App 名字',sel:'#home .desktop-app',tip:'图标下面的文字',ex:'color: #5c5470; font-size: 11px;',noDesc:true},
  {id:'dock',name:'底栏',sel:'#home .desktop-dock',tip:'屏幕最下面常驻的那一排',ex:'background: rgba(255,255,255,.5); border-radius: 26px;'},
  {id:'dots',name:'页码点',sel:'#home .desktop-pages',tip:'翻页的小圆点',ex:'color: #8fb5d2; opacity: .8;'}]},
 comm:{key:'snowfall-comm-parts-v1',name:'通讯',pane:'themeComm',bgSel:'#chat .chat-messages',parts:[
  {id:'top',name:'顶栏',sel:'#chat>header, #communications>.comm-header',tip:'聊天页和通讯列表最上面那一栏',ex:'background: rgba(255,255,255,.7); color: #3e3655;'},
  {id:'bg',name:'聊天背景',sel:'#chat .chat-messages',tip:'聊天记录的背景（背景图片请用上面的上传）',ex:'background: linear-gradient(180deg,#f7f2fb,#eef3f9);'},
  {id:'mine',name:'我的气泡',sel:'#chat .bubble.mine',tip:'我发的消息',ex:'background: #e9dcf5; color: #3e3655; border-radius: 18px 18px 4px 18px;'},
  {id:'theirs',name:'角色气泡',sel:'#chat .bubble:not(.mine)',tip:'角色发的消息',ex:'background: #ffffff; color: #3e3655; border-radius: 18px 18px 18px 4px;'},
  {id:'time',name:'消息时间 / 已读',sel:'#chat .msg-meta, #chat .msg-divider',tip:'气泡下面的时间、已读未读，以及中间的时间分隔',ex:'color: #a59bb5; font-size: 10px;',noDesc:true},
  {id:'name',name:'名字 / 备注旁',sel:'#chat>header b, #chat>header small, #communications .comm-row strong',tip:'聊天页顶上的名字、列表里的名字',ex:'color: #3e3655; letter-spacing: .5px;',noDesc:true},
  {id:'face',name:'头像框',sel:'#communications .comm-face, #chat .chat-face',tip:'头像外面的框',ex:'border: 2px solid #e9dcf5; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,.08);'},
  {id:'input',name:'底栏（输入框）',sel:'#chat .composer',tip:'聊天页最下面的输入栏',ex:'background: rgba(255,255,255,.8); border-radius: 22px;'},
  {id:'buttons',name:'各种按键',sel:'#chat .composer button, #chat>header .header-action, #communications .comm-icon',tip:'发送键、资料键、搜索和加号',ex:'background: #3e3655; color: #fff; border-radius: 999px;'},
  {id:'list',name:'列表行',sel:'#communications .comm-row',tip:'通讯列表里每一行',ex:'background: rgba(255,255,255,.6); border-radius: 16px;'},
  {id:'tabs',name:'通讯底栏',sel:'#communications .comm-tabs',tip:'通讯 / 通讯录 / 我 那一排',ex:'background: rgba(255,255,255,.8);'},
  {id:'packet',name:'红包 / 转账卡面',sel:'#chat .chat-card',tip:'聊天里的红包、转账卡片（聊天功能做好后生效）',ex:'background: linear-gradient(135deg,#f6c9c9,#e99a9a); color: #fff; border-radius: 14px;'}]},
 enc:{key:'snowfall-encounter-parts-v1',name:'相遇',pane:'themeEncounter',parts:[
  {id:'top',name:'顶栏',sel:'#encounter>header',tip:'最上面那一栏',ex:'background: rgba(255,255,255,.7);'},
  {id:'bg',name:'背景',sel:'#encounter .story-scroll',tip:'故事区域的背景',ex:'background: linear-gradient(180deg,#fbf8f3,#f3efe6);'},
  {id:'title',name:'章节标题',sel:'#encounter #storyTitle, #encounter .section-label',tip:'故事名和章节小字',ex:'color: #5a4a3a; font-family: serif;',noDesc:true},
  {id:'story',name:'故事段落',sel:'#encounter .story-entry:not(.mine)',tip:'AI 写的叙事',ex:'color: #3e3655; line-height: 1.9; font-size: 15px;'},
  {id:'mine',name:'你的行动',sel:'#encounter .story-entry.mine',tip:'你输入的行动',ex:'background: rgba(233,220,245,.5); border-radius: 14px; padding: 10px;'},
  {id:'choices',name:'选项按钮',sel:'#encounter .story-choices button',tip:'可以点的剧情选项',ex:'background: #fff; border: 1px solid #e3d7c6; border-radius: 999px;'},
  {id:'input',name:'底栏（输入框）',sel:'#encounter .composer',tip:'最下面的输入栏',ex:'background: rgba(255,255,255,.85); border-radius: 22px;'}]}
};
// These definitions contain only plain objects, arrays and primitives.
function freezeDefinitions(value){
 if(value&&typeof value==='object'){for(const child of Object.values(value))freezeDefinitions(child);Object.freeze(value)}
 return value;
}
freezeDefinitions(GROUPS);
const PROPS=new Set(['background','background-color','background-image','background-size','background-position','background-repeat','color','border','border-color','border-width','border-style','border-radius','box-shadow','text-shadow','font-size','font-weight','font-family','font-style','letter-spacing','line-height','opacity','padding','backdrop-filter','-webkit-backdrop-filter','text-align']);
const FUNCS=new Set(['rgb','rgba','hsl','hsla','linear-gradient','radial-gradient','repeating-linear-gradient','repeating-radial-gradient','conic-gradient','blur','saturate','brightness','contrast']);
const MAX=2000;
function parse(src){
  src=String(src||'');if(src.length>MAX)throw Error(`最多 ${MAX} 个字符`);
  const css=src.replace(/\/\*[\s\S]*?\*\//g,'');
  if(!/^[\w\s:#.,%();+\/'"-]*$/.test(css)||css.includes('/*'))throw Error('只写「属性: 值;」，不要大括号、选择器、链接或脚本');
  const out=[];
  for(const part of css.split(';')){if(!part.trim())continue;const i=part.indexOf(':');const prop=part.slice(0,i).trim().toLowerCase(),val=part.slice(i+1).trim();
    if(i<0||!val)throw Error('请用「属性: 值;」格式');
    if(!PROPS.has(prop))throw Error(`不支持「${prop}」`);
    if([...val.matchAll(/([\w-]+)\s*\(/g)].some(m=>!FUNCS.has(m[1].toLowerCase()))||/url\s*\(|var\s*\(/i.test(val)||(window.CSS&&CSS.supports&&!CSS.supports(prop,val)))throw Error(`「${prop}」的值不受支持`);
    out.push([prop,val])}
  return out;
}
const W='html:root:root:root body ',TEXT=/^(color|font-|letter-spacing|line-height|text-)/;
const okImage=s=>typeof s==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)&&s.length<1500000;
let storageReadable=true,storageIssue='',setsCache=null,storageWarning=null;
function validGroupData(g,v){
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const known=new Set(GROUPS[g].parts.map(p=>p.id));
 for(const [key,value] of Object.entries(v)){
  if(known.has(key)){if(typeof value!=='string'||value.length>MAX)return false;try{parse(value)}catch{return false}}
  else if(key==='bgImage'){if(g!=='comm'||!okImage(value))return false}
  else if(key==='global'){if(g!=='desk'||typeof value!=='string'||value.length>8000)return false}
 }
 return true;
}
const SETS='snowfall-theme-sets-v1';
function validSets(v){
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 for(const g of Object.keys(GROUPS)){
  if(v[g]===undefined)continue;
  if(!Array.isArray(v[g])||v[g].length>30||!v[g].every(item=>item&&typeof item==='object'&&!Array.isArray(item)&&typeof item.name==='string'&&item.name.length<=30&&validGroupData(g,item.data)&&(item.at===undefined||Number.isFinite(item.at))))return false;
 }
 return true;
}
function showStorageWarning(){
 if(storageWarning)return;
 storageWarning=document.createElement('div');storageWarning.id='themePartsStorageWarning';
 storageWarning.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;box-sizing:border-box;background:rgba(255,255,255,.97);color:#555;text-align:center;font-size:14px;line-height:1.7';
 const text=document.createElement('div');text.textContent='分区美化或整套预设数据无法读取，已暂停保存、改名、删除和导入。请先到「设置 → 备份导入与导出」导出备份；确认不需要恢复原数据后，再明确重置。';
 const reset=document.createElement('button');reset.type='button';reset.textContent='明确重置分区美化数据';
 reset.style.cssText='border:1px solid #bbb;border-radius:14px;background:#fff;color:#555;padding:10px 16px;font:inherit';
 reset.onclick=()=>{
  if(!confirm('这会删除本机保存的桌面、通讯、相遇分区 CSS 和整套预设，且不可撤销。建议先导出备份。确定重置吗？'))return;
  try{
   for(const g in GROUPS)localStorage.removeItem(GROUPS[g].key);
   localStorage.removeItem('snowfall-theme-sets-v1');
   for(const g in GROUPS){data[g]={};apply(g);fill(g,{})}
   setsCache={};storageReadable=true;storageIssue='';storageWarning.remove();storageWarning=null;
   document.querySelectorAll('.tp-set-select').forEach(sel=>{sel.replaceChildren(el('option','','还没有整套预设'))});
  }catch(e){text.textContent='重置失败：浏览器未能删除分区美化数据。'}
 };
 storageWarning.append(text,reset);document.body.append(storageWarning);
}
function load(k,g){
 if(!storageReadable)return {};
 try{const raw=localStorage.getItem(k);if(raw===null)return {};const value=JSON.parse(raw);if(!validGroupData(g,value)){storageReadable=false;storageIssue='分区数据结构或 CSS 无法识别：'+k;return {}}return value}
 catch{storageReadable=false;storageIssue='分区数据无法解析或读取：'+k;return {}}
}
const data={};for(const g in GROUPS)data[g]=load(GROUPS[g].key,g);
function cssFor(g,src){
  let text='';
  for(const p of GROUPS[g].parts){let rules=[];try{rules=parse(src[p.id]||'')}catch{rules=[]}if(!rules.length)continue;
    const sels=p.sel.split(',').map(s=>W+s.trim());
    const box=rules.filter(([k])=>!TEXT.test(k)),txt=rules.filter(([k])=>TEXT.test(k));
    if(box.length)text+=`${sels.join(',')}{${box.map(([k,v])=>k+':'+v).join(';')}}\n`;
    if(txt.length)text+=`${sels.concat(p.noDesc?[]:sels.map(s=>s+' *')).join(',')}{${txt.map(([k,v])=>k+':'+v).join(';')}}\n`}
  if(GROUPS[g].bgSel&&okImage(src.bgImage))text+=`${W+GROUPS[g].bgSel}{background-image:url("${src.bgImage}");background-size:cover;background-position:center}\n`;
  return text;
}
function apply(g,src){
  const id='snowParts-'+g;let st=$(id);if(!st){st=el('style');st.id=id;document.head.append(st)}
  st.textContent=cssFor(g,src||data[g]);
}
for(const g in GROUPS)apply(g);
// Public save accepts plain JSON data only. Snapshot descriptors before validation;
 // never invoke caller getters or custom serialization hooks.
 function copyJSONInput(value,ancestors=new Set()){
  if(value===null||typeof value==='string'||typeof value==='boolean'||Number.isFinite(value))return value;
  if(typeof value!=='object'||ancestors.has(value))throw Error('Expected JSON data');
  const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
  if(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)throw Error('Expected plain JSON data');
  const descriptors=Object.getOwnPropertyDescriptors(value),keys=Reflect.ownKeys(descriptors);
  const result=array?[]:Object.create(null);
  if(array&&(keys.length!==descriptors.length.value+1||keys.some(k=>k!=='length'&&(typeof k!=='string'||!/^\d+$/.test(k)||String(Number(k))!==k||Number(k)>=descriptors.length.value))))throw Error('Expected dense JSON array');
  ancestors.add(value);
  for(const key of keys){
   if(array&&key==='length')continue;
   const descriptor=descriptors[key];
   if(typeof key!=='string'||!descriptor.enumerable||!Object.prototype.hasOwnProperty.call(descriptor,'value'))throw Error('Expected JSON data property');
   result[key]=copyJSONInput(descriptor.value,ancestors);
  }
  ancestors.delete(value);
  return result;
 }
 function saveGroup(g,next){
  if(!storageReadable){showStorageWarning();return '分区美化数据读取异常，已暂停写入。'}
  let merged;
  try{merged=copyJSONInput(next)}catch{return '分区数据无法序列化，原始数据未覆盖。'}
  if(!validGroupData(g,merged)){storageReadable=false;storageIssue='待保存的分区数据校验失败';showStorageWarning();return '分区数据校验失败，原始数据未覆盖。'}
  const known=new Set([...GROUPS[g].parts.map(p=>p.id),'bgImage','global']);
  Object.entries(data[g]).forEach(([key,value])=>{if(!known.has(key))merged[key]=value});
  // Commit the same detached JSON record that is persisted, not caller-owned references.
  let raw,committed;
  try{raw=JSON.stringify(merged);committed=JSON.parse(raw)}catch{return '分区数据无法序列化，原始数据未覆盖。'}
  if(!validGroupData(g,committed))return '分区数据校验失败，原始数据未覆盖。';
  try{localStorage.setItem(GROUPS[g].key,raw)}catch{return '保存失败：存储空间不足（背景图太大可以换一张小一点的）'}
  data[g]=committed;apply(g);return '';
 }
 function draft(g){const o={};GROUPS[g].parts.forEach(p=>{const t=$(`part-${g}-${p.id}`);o[p.id]=t?t.value:(data[g][p.id]||'')});if(GROUPS[g].bgSel){const image=bgDraft[g]!==undefined?bgDraft[g]:data[g].bgImage;if(okImage(image))o.bgImage=image}return o}
const bgDraft={};
// Read-only raw-record preflight; key dispatch belongs to this storage owner.
function validRecord(key,value){
 try{if(key===SETS)return validSets(value);const g=Object.keys(GROUPS).find(g=>GROUPS[g].key===key);return g!==undefined&&validGroupData(g,value)}catch{return false}
}
// Preserve legacy API names/shape; callers can only mutate their own detached snapshots.
window.snowThemeParts=Object.freeze({GROUPS,parse,apply,draft,cssFor,validRecord,data:()=>JSON.parse(JSON.stringify(data)),save:saveGroup});
window.snowDesktopParts=Object.freeze({apply:src=>apply('desk',src),parse,PARTS:GROUPS.desk.parts,draft:()=>draft('desk')});
if(isPreview)return;

/* ---------- 整套预设（可切换） ---------- */
const loadSets=()=>{
 if(!storageReadable)return {};
 if(setsCache)return setsCache;
 try{const raw=localStorage.getItem(SETS);if(raw===null){setsCache={};return setsCache}const v=JSON.parse(raw);if(!validSets(v)){storageReadable=false;storageIssue='整套主题预设结构无法识别';showStorageWarning();return {}}setsCache=v;return v}
 catch{storageReadable=false;storageIssue='整套主题预设无法解析或读取';showStorageWarning();return {}}
};
const editSets=()=>JSON.parse(JSON.stringify(loadSets()));
const storeSets=v=>{
 if(!storageReadable){showStorageWarning();return false}
 if(!validSets(v)){storageReadable=false;storageIssue='整套主题预设校验失败';showStorageWarning();return false}
 try{localStorage.setItem(SETS,JSON.stringify(v));setsCache=v;return true}catch{alert('预设保存失败：存储空间不足');return false}
};
const stamp=()=>{const d=new Date();return `${d.getMonth()+1}.${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`};

/* ---------- 每一页的界面 ---------- */
function fill(g,src){GROUPS[g].parts.forEach(p=>{const t=$(`part-${g}-${p.id}`);if(t)t.value=src[p.id]||''});if(g==='desk'&&typeof src.global==='string'&&$('beautyGlobalCSS'))$('beautyGlobalCSS').value=src.global;if(GROUPS[g].bgSel){bgDraft[g]=okImage(src.bgImage)?src.bgImage:'';showBg(g)}
  const pane=$(GROUPS[g].pane);if(pane)pane.dispatchEvent(new Event('input',{bubbles:true}))}
function showBg(g){const im=$(`bgimg-${g}`);if(!im)return;const v=bgDraft[g]!==undefined?bgDraft[g]:data[g].bgImage;if(okImage(v)){im.src=v;im.hidden=false}else{im.removeAttribute('src');im.hidden=true}}
async function shrink(file,max=1080){const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(url)}}
function build(g){
  const G=GROUPS[g],pane=$(G.pane);if(!pane||pane.querySelector('.tp-box'))return;
  const box=el('div','tp-box');box.id='tp-'+g;
  // 整套预设
  const sets=el('div','tp-sets');const sel=el('select','tp-set-select');const sv=el('button','tp-btn','存为整套预设'),rn=el('button','tp-btn','改名'),dl=el('button','tp-btn','删除');[sv,rn,dl].forEach(b=>b.type='button');
  sets.append(el('span','tp-label','整套预设'),sel,sv,rn,dl);
  const io=el('div','tp-io');const ex=el('button','tp-btn','导出');ex.type='button';const im=el('label','tp-btn tp-file','导入');const inp=el('input');inp.type='file';inp.accept='.json,.png,.docx,.txt,application/json,image/png';im.append(inp);
  const exMenu=el('div','tp-menu');exMenu.hidden=true;['JSON','PNG 图片','DOCX 文档'].forEach((n,i)=>{const b=el('button','tp-btn',n);b.type='button';b.onclick=()=>{exMenu.hidden=true;exportAll(['json','png','docx'][i])};exMenu.append(b)});
  ex.onclick=()=>exMenu.hidden=!exMenu.hidden;
  io.append(el('span','tp-label','导入 / 导出（全部美化）'),ex,im,exMenu);
  const st=el('p','theme-note tp-status');st.setAttribute('role','status');
  function refreshSets(pick){const list=loadSets()[g]||[];sel.replaceChildren(el('option','',list.length?'切换到…':'还没有整套预设'));sel.options[0].value='';list.forEach((s,i)=>{const o=el('option','',s.name);o.value=i;sel.append(o)});sel.value=pick!==undefined?String(pick):''}
  function selectedPresetIndex(list){
    if(sel.value==='')return -1;
    const index=Number(sel.value);
    return Number.isInteger(index)&&index>=0&&index<list.length?index:-1;
  }
  sel.onchange=()=>{const list=loadSets()[g]||[];const index=selectedPresetIndex(list),s=index>=0?list[index]:null;if(!s)return;fill(g,s.data);st.textContent=`已切换到「${s.name}」，预览里看看，满意就点保存。`};
  sv.onclick=()=>{const all=editSets();const list=all[g]||[];const def=`${G.name}预设 ${list.length+1} · ${stamp()}`;const name=prompt('预设名字（不改就用默认名字）',def);if(name===null)return;
    const d=draft(g);if(g==='desk'&&$('beautyGlobalCSS'))d.global=$('beautyGlobalCSS').value;list.push({name:(name.trim()||def).slice(0,30),data:d,at:Date.now()});all[g]=list.slice(-30);if(storeSets(all)){refreshSets(all[g].length-1);st.textContent='已存为整套预设。'}};
  rn.onclick=()=>{const all=editSets(),list=all[g]||[],index=selectedPresetIndex(list),s=index>=0?list[index]:null;if(!s){st.textContent='先在下拉框选一个预设';return}const v=prompt('新名字',s.name);if(v&&v.trim()){s.name=v.trim().slice(0,30);if(storeSets(all))refreshSets(index)}};
  dl.onclick=()=>{const all=editSets(),list=all[g]||[],i=selectedPresetIndex(list),s=i>=0?list[i]:null;if(!s){st.textContent='先在下拉框选一个预设';return}if(!confirm(`删除整套预设「${s.name}」？`))return;all[g].splice(i,1);if(storeSets(all))refreshSets()};
  inp.onchange=async()=>{const f=inp.files[0];inp.value='';if(!f)return;try{await importFile(f);st.textContent='导入好了，已经应用。'}catch(e){st.textContent='导入失败：'+(e.message||e)}};
  box.append(sets,io,st);
  // 总 CSS（通讯 / 相遇才需要新建；桌面用原来的全局主题 CSS 框）
  let total=$('beautyGlobalCSS');
  if(g!=='desk'){const l=el('label','tp-total');l.append(el('span','tp-part-name','总 CSS（把 AI 给的一整段贴这里，再点 AI 分类）'));total=el('textarea');total.id='total-'+g;total.rows=3;total.maxLength=8000;total.spellcheck=false;total.placeholder='可以带选择器和大括号，AI 会拆开';total.dataset.cssPreset='total-'+g;total.dataset.cssPresetName=G.name+'总 CSS';l.append(total);box.append(l)}
  else total.maxLength=8000;
  const split=el('button','secondary tp-split','AI 分类：把总 CSS 拆到各分区');split.type='button';box.append(split);
  // 背景图
  if(G.bgSel){const bg=el('div','tp-bg');const lab=el('label','tp-btn tp-file','上传聊天背景图');const fi=el('input');fi.type='file';fi.accept='image/*';lab.append(fi);const rm=el('button','tp-btn','去掉背景图');rm.type='button';const img=el('img','tp-bg-img');img.id='bgimg-'+g;img.alt='聊天背景预览';img.hidden=true;
    fi.onchange=async()=>{const f=fi.files[0];fi.value='';if(!f)return;try{bgDraft[g]=await shrink(f);showBg(g);pane.dispatchEvent(new Event('input',{bubbles:true}))}catch{st.textContent='图片读取失败'}};
    rm.onclick=()=>{bgDraft[g]='';showBg(g);pane.dispatchEvent(new Event('input',{bubbles:true}))};bg.append(lab,rm,img);box.append(bg)}
  box.append(el('h4','tp-h',`分区 CSS · ${G.name}里可以单独美化的部分`));
  G.parts.forEach(p=>{const l=el('label','tp-part');l.append(el('span','tp-part-name',p.name));const t=el('textarea');t.id=`part-${g}-${p.id}`;t.rows=2;t.maxLength=MAX;t.spellcheck=false;t.placeholder=p.ex;t.value=data[g][p.id]||'';t.dataset.cssPreset=`${g}-${p.id}`;t.dataset.cssPresetName=p.name;l.append(t,el('small','tp-tip',p.tip));box.append(l)});
  const row=el('div','tp-actions');const save=el('button','',g==='desk'?'保存分区 CSS':`保存${G.name}美化`);save.type='button';const clr=el('button','secondary','清空');clr.type='button';row.append(save,clr);box.append(row);
  const st2=el('p','theme-note tp-status');st2.setAttribute('role','status');box.append(st2);
  function doSave(quiet){const next={},bad=[];G.parts.forEach(p=>{const t=$(`part-${g}-${p.id}`);const v=t.value.trim();try{parse(v);t.removeAttribute('aria-invalid');if(v)next[p.id]=v}catch(e){bad.push(p.name+'：'+e.message);t.setAttribute('aria-invalid','true')}});
    if(G.bgSel){const b=bgDraft[g]!==undefined?bgDraft[g]:data[g].bgImage;if(okImage(b))next.bgImage=b}
    if(bad.length){st2.textContent='没保存，'+bad.join('；');return false}const err=saveGroup(g,next);if(err){st2.textContent=err;return false}if(!quiet)st2.textContent='已保存并应用。';return true}
  save.onclick=()=>doSave(false);
  clr.onclick=()=>{if(!confirm(`清空${G.name}的分区 CSS？`))return;G.parts.forEach(p=>$(`part-${g}-${p.id}`).value='');if(G.bgSel)bgDraft[g]='';showBg(g);doSave(false)};
  if(g==='desk'){const form=total.closest('form');if(form)form.addEventListener('submit',()=>doSave(true))}
  split.onclick=()=>aiSplit(g,total,st);
  // 放的位置：桌面放在「全局主题 CSS」后面，其他放在模板后面
  if(g==='desk'){const d=total.closest('details');(d||total.closest('label')).after(box)}
  else{const tpl=pane.querySelector('.theme-template');(tpl||pane.firstElementChild).after(box)}
  refreshSets();showBg(g);
}
async function aiSplit(g,total,st){
  const src=total.value.trim();if(!src){st.textContent='总 CSS 框是空的。先把 CSS 粘进去。';return}
  const c=window.snowSubApi?window.snowSubApi():null;
  if(!c||!c.enabled||!c.base||!c.key||!c.model){st.textContent='还没连接 API：到「设置 → 副文字 API」或「文字 API」填好再来。';return}
  st.textContent='正在分类…（'+(c.sub?'副文字 API':'主文字 API')+'）';
  const G=GROUPS[g];const parts=G.parts.map(p=>`${p.id}（${p.name}）：${p.tip}`).join('\n');
  const prompt=`把下面这段手机${G.name}界面的 CSS 拆分归类。输出 JSON，键为：${g==='desk'?'global（只放 --ice-text、--ice-muted、--ice-50、--ice-100、--ice-200、--ice-300、--ice-glass、--ice-border、--ice-dock、--theme-accent 这些颜色变量）以及':''}下面这些分区：
${parts}
每个值都是一段只含「属性: 值;」的文字，不写选择器、大括号、url()、var()、!important。只能用这些属性：${[...PROPS].join('、')}。用不上的分区给空字符串。不属于任何分区、或用了不支持写法的内容直接丢掉。只输出 JSON。

CSS：
${src.slice(0,8000)}`;
  try{
    const endpoint=c.base.endsWith('/chat/completions')?c.base:c.base.replace(/\/+$/,'')+'/chat/completions';
    const ctl=new AbortController();const tm=setTimeout(()=>ctl.abort(),120000);
    let r;try{r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},body:JSON.stringify({model:c.model,messages:[{role:'system',content:'你是 CSS 整理助手，只输出 JSON。'},{role:'user',content:prompt}],stream:false}),signal:ctl.signal,credentials:'omit'})}finally{clearTimeout(tm)}
    if(!r.ok)throw Error('接口返回 HTTP '+r.status);
    const j=await r.json();const txt=j?.choices?.[0]?.message?.content||'';const m=txt.match(/\{[\s\S]*\}/);if(!m)throw Error('AI 没有按格式返回');
    const out=JSON.parse(m[0]);const filled=[],dropped=[];
    G.parts.forEach(p=>{const v=String(out[p.id]||'').replace(/!important/gi,'').trim();if(!v)return;try{parse(v);$(`part-${g}-${p.id}`).value=v;filled.push(p.name)}catch{dropped.push(p.name)}});
    if(g==='desk'&&typeof out.global==='string')total.value=out.global.trim();
    $(G.pane).dispatchEvent(new Event('input',{bubbles:true}));
    st.textContent=(filled.length?'已拆到：'+filled.join('、')+'。':'没有可以放进分区的内容。')+(dropped.length?'（'+dropped.join('、')+' 格式不对，没放进去）':'')+' 预览里看看，满意再点保存。';
  }catch(e){st.textContent='分类失败：'+(e.name==='AbortError'?'超时':e.message);if(window.snowLog)window.snowLog('CSS 分类',e.message||String(e))}
}

/* ---------- 导入导出：JSON / PNG（数据藏在图片里）/ DOCX ---------- */
function bundle(){
  if(!storageReadable)throw Error('分区美化数据读取异常，请先导出设置备份并明确恢复。');
  const owner=window.snowfallTheme;
  if(!owner||typeof owner.getGlobalCSS!=='function')throw Error('主题存储接口未加载，无法导出桌面配色。');
  const globalCSS=owner.getGlobalCSS();
  return {type:'xueluo-theme',version:1,exportedAt:new Date().toISOString(),desk:{...data.desk,global:globalCSS},comm:{...data.comm},enc:{...data.enc}}
}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=t[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}})();
const u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255];
async function exportAll(kind){
  const b=bundle();const json=JSON.stringify(b);const day=new Date().toISOString().slice(0,10);
  if(kind==='json'){download(new Blob([JSON.stringify(b,null,1)],{type:'application/json'}),`雪落机美化-${day}.json`);return}
  if(kind==='png'){
    const c=document.createElement('canvas');c.width=720;c.height=960;const x=c.getContext('2d');
    const g=x.createLinearGradient(0,0,0,960);g.addColorStop(0,'#f6f8fb');g.addColorStop(1,'#e6eef6');x.fillStyle=g;x.fillRect(0,0,720,960);
    x.fillStyle='#2f4559';x.font='600 44px sans-serif';x.fillText('雪落机 · 美化',56,120);x.font='24px sans-serif';x.fillStyle='#71879b';x.fillText('把这张图导入「主题」就能用',56,170);
    const colors=[...json.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(m=>m[0]).filter((v,i,a)=>a.indexOf(v)===i).slice(0,12);
    colors.forEach((col,i)=>{x.fillStyle=col;x.beginPath();x.arc(96+(i%6)*104,300+Math.floor(i/6)*110,40,0,7);x.fill()});
    x.fillStyle='#71879b';x.font='22px sans-serif';const cnt=g2=>Object.keys(b[g2]).filter(k=>k!=='global'&&k!=='bgImage'&&b[g2][k]).length;
    x.fillText(`桌面 ${cnt('desk')} 处 · 通讯 ${cnt('comm')} 处 · 相遇 ${cnt('enc')} 处`,56,560);x.fillText(day,56,600);
    x.fillText('提示：用微信、QQ 发送时请选「原图」或发文件，',56,820);x.fillText('否则图片里的数据会被压缩掉。',56,856);
    const png=new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer());
    const kw=new TextEncoder().encode('xueluo-theme'),val=new TextEncoder().encode(btoa(unescape(encodeURIComponent(json))));
    const body=new Uint8Array(kw.length+1+val.length);body.set(kw,0);body[kw.length]=0;body.set(val,kw.length+1);
    const type=new TextEncoder().encode('tEXt');const crcIn=new Uint8Array(4+body.length);crcIn.set(type,0);crcIn.set(body,4);
    const chunk=new Uint8Array(12+body.length);chunk.set(u32(body.length),0);chunk.set(type,4);chunk.set(body,8);chunk.set(u32(CRC(crcIn)),8+body.length);
    const out=new Uint8Array(png.length+chunk.length);out.set(png.slice(0,33),0);out.set(chunk,33);out.set(png.slice(33),33+chunk.length);
    download(new Blob([out],{type:'image/png'}),`雪落机美化-${day}.png`);return}
  if(kind==='docx'){
    const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const paras=[];const P=(t,h)=>paras.push(`<w:p>${h?'<w:pPr><w:pStyle w:val="Heading'+h+'"/></w:pPr>':''}<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`);
    P('雪落机美化',1);P('导入方法：主题 → 任意美化页 →「导入」，选这个文件。');
    if(b.desk.global){P('总 CSS',2);b.desk.global.split(';').filter(s=>s.trim()).forEach(s=>P(s.trim()+';'))}
    for(const g of ['desk','comm','enc']){const G=GROUPS[g];const have=G.parts.filter(p=>b[g][p.id]);if(!have.length)continue;P(G.name,2);have.forEach(p=>{P(`【${G.name}·${p.name}】`);b[g][p.id].split(';').filter(s=>s.trim()).forEach(s=>P(s.trim()+';'))})}
    const doc=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('')}</w:body></w:document>`;
    const files=[['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml',doc]];
    download(new Blob([zip(files)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),`雪落机美化-${day}.docx`);}
}
function zip(files){const enc=new TextEncoder();const parts=[],central=[];let off=0;
  const le16=n=>[n&255,n>>>8&255],le32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
  for(const [name,text] of files){const nb=enc.encode(name),db=enc.encode(text),crc=CRC(db);
    const head=new Uint8Array([...le32(0x04034b50),...le16(20),...le16(0x0800),...le16(0),...le16(0),...le16(0),...le32(crc),...le32(db.length),...le32(db.length),...le16(nb.length),...le16(0)]);
    parts.push(head,nb,db);
    central.push(new Uint8Array([...le32(0x02014b50),...le16(20),...le16(20),...le16(0x0800),...le16(0),...le16(0),...le16(0),...le32(crc),...le32(db.length),...le32(db.length),...le16(nb.length),...le16(0),...le16(0),...le16(0),...le16(0),...le32(0),...le32(off)]),nb);
    off+=head.length+nb.length+db.length}
  const cSize=central.reduce((a,b)=>a+b.length,0);
  const end=new Uint8Array([...le32(0x06054b50),...le16(0),...le16(0),...le16(files.length),...le16(files.length),...le32(cSize),...le32(off),...le16(0)]);
  return new Blob([...parts,...central,end]);
}
function readPngText(buf){const v=new DataView(buf),b=new Uint8Array(buf);if(v.getUint32(0)!==0x89504e47)throw Error('不是 PNG 图片');let p=8;
  while(p+8<=b.length){const len=v.getUint32(p),type=String.fromCharCode(...b.slice(p+4,p+8));if(type==='tEXt'){const body=b.slice(p+8,p+8+len);const z=body.indexOf(0);const kw=new TextDecoder().decode(body.slice(0,z));if(kw==='xueluo-theme')return decodeURIComponent(escape(atob(new TextDecoder().decode(body.slice(z+1)))))}if(type==='IEND')break;p+=12+len}
  throw Error('这张图片里没有雪落机美化数据（可能被聊天软件压缩过，请让对方发原图或文件）')}
function fromText(text){
  const t=text.trim();const m=t.match(/\{[\s\S]*\}/);if(m){try{const j=JSON.parse(m[0]);if(j&&(j.type==='xueluo-theme'||j.desk||j.comm||j.enc))return j}catch{}}
  // 按「【通讯·我的气泡】」或单独一行分区名来切
  const out={desk:{},comm:{},enc:{}};let cur=null;const names=[];for(const g in GROUPS)for(const p of GROUPS[g].parts)names.push({g,p});
  for(let line of t.split(/\n/)){line=line.trim();if(!line)continue;
    const head=line.replace(/[【】\[\]：:#*\s]/g,'');
    const hit=names.find(({g,p})=>head===GROUPS[g].name+'·'+p.name||head===p.name||head===p.name+'CSS')||null;
    if(hit&&!/:\s*[^;]+;/.test(line)){cur=hit;continue}
    if(/^总CSS$/.test(head)){cur={g:'desk',p:{id:'global'}};continue}
    if(/^--ice-|^--theme-accent/.test(line)){out.desk.global=(out.desk.global||'')+line.replace(/;?$/,';')+' ';continue}
    if(cur&&/^[\w-]+\s*:\s*[^;]+;?$/.test(line)){out[cur.g][cur.p.id]=(out[cur.g][cur.p.id]||'')+line.replace(/;?$/,';')+' '}}
  return out}
async function importFile(f){
  if(!storageReadable){showStorageWarning();throw Error('当前分区美化数据无法读取，已暂停导入以保护原数据。请先备份并明确重置。')}
  if(f.size>8*1024*1024)throw Error('文件太大');
  const name=f.name.toLowerCase();let b;
  if(name.endsWith('.png')||f.type==='image/png')b=JSON.parse(readPngText(await f.arrayBuffer()));
  else if(name.endsWith('.docx')){if(!window.snowDocx)throw Error('读取 docx 的组件没加载');b=fromText((await window.snowDocx.read(f)).text)}
  else b=fromText(await f.text());
  if(!b||typeof b!=='object'||Array.isArray(b))throw Error('文件内容看不懂');
  if(b.type!==undefined&&b.type!=='xueluo-theme')throw Error('主题文件类型不受支持');
  if(b.version!==undefined&&b.version!==1)throw Error('主题文件版本不受支持');
  const staged={},globalProvided=!!(b.desk&&Object.prototype.hasOwnProperty.call(b.desk,'global'));
  let globalCSS='';
  for(const g in GROUPS){
    if(b[g]===undefined)continue;
    const src=b[g];if(!src||typeof src!=='object'||Array.isArray(src)||!validGroupData(g,src))throw Error(GROUPS[g].name+' 分区结构无效，未执行任何写入');
    // Keep JSON own keys (including __proto__) compatible with saveGroup's plain-data boundary.
    const next=Object.create(null),known=new Set([...GROUPS[g].parts.map(p=>p.id),'bgImage','global']);
    for(const p of GROUPS[g].parts){
      if(!Object.prototype.hasOwnProperty.call(src,p.id))continue;
      const value=src[p.id];if(typeof value!=='string')throw Error(GROUPS[g].name+'·'+p.name+' 必须是 CSS 文本，未执行任何写入');
      const css=value.trim();if(!css)continue;
      try{parse(css)}catch{throw Error(GROUPS[g].name+'·'+p.name+' CSS 格式无效，未执行任何写入')}
      next[p.id]=css;
    }
    if(GROUPS[g].bgSel&&src.bgImage!==undefined){
      if(src.bgImage!==''&&!okImage(src.bgImage))throw Error(GROUPS[g].name+' 背景图片格式无效，未执行任何写入');
      if(src.bgImage)next.bgImage=src.bgImage;
    }
    if(g==='desk'){
      if(src.global!==undefined&&typeof src.global!=='string')throw Error('桌面全局 CSS 必须是文本，未执行任何写入');
      if(src.global!==undefined)next.global=src.global;
      else if(data.desk.global!==undefined)next.global=data.desk.global;
      if(src.global!==undefined){globalCSS=src.global; }
    }
    for(const [key,value] of Object.entries(src))if(!known.has(key))next[key]=value;
    if(!validGroupData(g,next))throw Error(GROUPS[g].name+' 分区数据结构无效，未执行任何写入');
    staged[g]=next;
  }
  const owner=window.snowfallTheme;
  if(globalProvided){
    if(typeof b.desk.global!=='string')throw Error('桌面全局 CSS 必须是文本，未执行任何写入');
    if(!owner||typeof owner.setGlobalCSS!=='function'||typeof owner.getGlobalCSS!=='function')throw Error('主题存储接口未加载，未执行任何写入');
  }
  if(!confirm('导入会覆盖当前的分区美化（桌面配色也会一起换），继续吗？'))throw Error('已取消');

  const previousRaw={},previousData={};for(const g of Object.keys(staged)){previousRaw[g]=localStorage.getItem(GROUPS[g].key);previousData[g]=data[g]}
  const previousGlobal=globalProvided?owner.getGlobalCSS():null,attempted=[];let globalApplied=false;
  try{
    if(globalProvided){const error=owner.setGlobalCSS(globalCSS);if(error)throw new Error('桌面配色：'+error);globalApplied=true}
    for(const g of Object.keys(staged)){
      attempted.push(g);
      const error=saveGroup(g,staged[g]);if(error)throw new Error(error);
      fill(g,staged[g]);
    }
  }catch(error){
    const rollbackFailures=[];
    for(const g of attempted.reverse()){
      try{
        const key=GROUPS[g].key,raw=previousRaw[g];
        if(raw===null)localStorage.removeItem(key);else localStorage.setItem(key,raw);
        data[g]=previousData[g];apply(g);fill(g,previousData[g]);
      }catch{rollbackFailures.push(GROUPS[g].key)}
    }
    if(globalApplied){try{const error=owner.setGlobalCSS(previousGlobal);if(error)rollbackFailures.push('little-phone-beauty-v1')}catch{rollbackFailures.push('little-phone-beauty-v1')}}
    if(rollbackFailures.length)throw new Error('导入失败，回滚也未完全成功：'+rollbackFailures.join('、')+'。请立即导出当前数据并人工恢复。');
    throw new Error('导入失败，已恢复原有数据：'+(error.message||'未知错误'));
  }
}
function start(){for(const g in GROUPS)build(g);if(!storageReadable)showStorageWarning()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
