/* 雪落机 · 面具（user 的设定）
   一个面具 = 你在故事里的一个身份：头像、名字、描述，以及常见 OC 设定条目。
   「使用中」的面具：名字和头像就是通讯「我」的名字和头像（两边互通），聊天时角色会读到它的设定。
   每个面具还能放「角色图片」（生图参考）和「锁脸图片」（以后生图时不管什么风格都用这张脸）。
   数据：snowfall-masks-v1。 */
(function(){
const KEY='snowfall-masks-v1';
const $=id=>document.getElementById(id);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const FIELDS=[['nick','称呼 / 昵称','角色怎么叫你'],['gender','性别',''],['age','年龄',''],['birthday','生日',''],['height','身高 / 体型',''],['look','外貌','发色、眼睛、气质、常见穿着…'],['personality','性格',''],['likes','喜欢',''],['dislikes','讨厌',''],['job','身份 / 职业 / 特长',''],['speech','说话方式 / 口头禅',''],['story','背景经历',''],['relation','和角色的关系','比如：青梅竹马、刚认识的同事'],['other','其他','']];
const MAX_REFS=4;
const P=()=>(typeof comm!=='undefined'&&comm.profile)||{};
let db={current:'',list:[]},storageReadable=true;
try{const raw=localStorage.getItem(KEY);if(raw!==null){const v=JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v)||!Array.isArray(v.list)||v.list.some(item=>!item||typeof item!=='object'||typeof item.id!=='string'))throw new Error('invalid mask storage');db=v}}catch{storageReadable=false}
function save(){if(!storageReadable)return false;try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{alert('面具保存失败：存储空间不足（图片可以少放几张）。');return false}}
function ensure(){if(!db.list.length){const p=P();const m={id:uid(),name:p.name||'我',avatar:p.avatar||'',desc:p.persona||'',fields:{},refs:[],face:''};db.list.push(m);db.current=m.id;save()}if(!db.list.some(m=>m.id===db.current))db.current=db.list[0].id}
const cur=()=>{ensure();return db.list.find(m=>m.id===db.current)};
// 使用中的面具，名字/头像以通讯「我」为准（两边互通）
function syncFromProfile(){const m=cur(),p=P();let ch=false;if(p.name&&m.name!==p.name){m.name=p.name;ch=true}if((p.avatar||'')!==(m.avatar||'')){m.avatar=p.avatar||'';ch=true}if(ch)save()}
function pushToProfile(){const m=cur(),p=P();if(typeof comm==='undefined')return;p.name=m.name||'我';if(m.avatar)p.avatar=m.avatar;else delete p.avatar;p.persona=personaText(m,1500);if(typeof commPersist==='function')commPersist();if(typeof renderComm==='function')renderComm()}
function personaText(m,limit=3000){const lines=[];if(m.desc)lines.push(m.desc.trim());FIELDS.forEach(([k,n])=>{const v=String((m.fields||{})[k]||'').trim();if(v)lines.push(n+'：'+v)});return lines.join('\n').slice(0,limit)}
function inject(){try{syncFromProfile();const m=cur();const t=personaText(m,3000);return `\n\n【用户（和你聊天的人）的设定：${m.name||'我'}，自然地体现，不要复述】`+(t?'\n'+t:'\n（没有填写更多设定）')}catch{return''}}
async function shrink(file,max){const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL(max<=256?'image/webp':'image/jpeg',.85)}finally{URL.revokeObjectURL(url)}}
function pick(cb,max){const i=el('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const f=i.files[0];if(!f)return;try{cb(await shrink(f,max))}catch{alert('图片读取失败')}};i.click()}

/* ---------- 生图参考（面具和档案共用的小组件） ---------- */
function refEditor(obj,onChange){
  const box=el('div','mk-refs');
  const draw=()=>{box.replaceChildren();
    box.append(el('div','mem-h','角色图片（生图参考，最多 '+MAX_REFS+' 张）'));
    const grid=el('div','mk-ref-grid');(obj.refs||[]).forEach((src,i)=>{const c=el('span','mk-ref');const im=el('img');im.src=src;im.alt='';const x=el('button','mk-ref-x','×');x.type='button';x.setAttribute('aria-label','删除这张');x.onclick=()=>{obj.refs.splice(i,1);onChange();draw()};c.append(im,x);grid.append(c)});
    if((obj.refs||[]).length<MAX_REFS){const add=el('button','mk-ref mk-ref-add','＋');add.type='button';add.setAttribute('aria-label','添加角色图片');add.onclick=()=>pick(src=>{obj.refs=obj.refs||[];obj.refs.push(src);onChange();draw()},900);grid.append(add)}
    box.append(grid);
    box.append(el('div','mem-h wd-gap','锁脸图片'));
    const fr=el('div','mk-face-row');const f=el('span','mk-face');if(obj.face){const im=el('img');im.src=obj.face;im.alt='锁脸图片';f.append(im)}else f.append(el('small','','未设置'));
    const side=el('div','mk-face-side');side.append(el('p','wb-tip','以后生图时，不管画什么风格，脸都以这张为准。建议用正脸、清晰、光线均匀的图。'));
    const r=el('div','wd-row');const up=el('button','wb-btn ghost mem-small',obj.face?'换一张':'上传锁脸图');up.type='button';up.onclick=()=>pick(src=>{obj.face=src;onChange();draw()},768);r.append(up);
    if(obj.face){const rm=el('button','wb-btn ghost mem-small','去掉');rm.type='button';rm.onclick=()=>{obj.face='';onChange();draw()};r.append(rm)}
    side.append(r);fr.append(f,side);box.append(fr);
    box.append(el('p','wb-tip','生图功能接上「设置 → 图像 API」后会自动用这里的图片。'));
  };draw();return box}
window.snowRefEditor=refEditor;

/* ---------- 界面 ---------- */
let editing=null,draft=null;
function sc(){return $('app-mask')}
function build(){const s=sc();if(!s||s.dataset.built)return;s.dataset.built='1';
  s.innerHTML='<header><button class="back" aria-label="返回">‹</button><b>面具</b><button type="button" class="header-action mk-new">＋ 新面具</button></header><div class="wb-body" id="mkBody"></div>';
  s.querySelector('.back').onclick=()=>{if(editing){if(draft&&draft.dirty&&!confirm('还没保存，确定返回吗？'))return;editing=null;draft=null;render()}else if(typeof go==='function')go('home')};
  s.querySelector('.mk-new').onclick=()=>{editing='new';draft={id:uid(),name:'',avatar:'',desc:'',fields:{},refs:[],face:'',dirty:false};render()};
}
function face(m,cls='mk-avatar'){const a=el('span',cls);if(m.avatar&&/^data:image\//.test(m.avatar)){const i=el('img');i.src=m.avatar;i.alt='';a.append(i)}else a.textContent=(m.avatar&&m.avatar.length<=2?m.avatar:(m.name||'我').slice(0,1));return a}
function render(){build();const b=$('mkBody');if(!b)return;b.replaceChildren();if(!storageReadable)b.append(el('p','wb-tip','原始面具数据无法读取，已暂停保存以保护旧数据。请先到「设置 → 备份导入与导出」导出备份，再修复或明确重置这份数据。'));sc().querySelector('.mk-new').hidden=!!editing;const head=sc().querySelector('header b');
  if(editing)return renderEdit(b,head);
  syncFromProfile();head.textContent='面具';
  b.append(el('p','wb-tip','面具就是你在故事里的身份。「使用中」的面具，名字和头像就是通讯里「我」的名字和头像，两边改哪边都行；聊天时角色会读到它的设定。'));
  db.list.forEach(m=>{const c=el('button','wb-card mem-role');c.type='button';const t=el('span','mem-role-text');t.append(el('b','',m.name||'未命名'),el('small','',(m.desc||personaText(m,60)||'还没有描述').slice(0,40)));
    c.append(face(m),t);if(m.id===db.current)c.append(el('span','mem-count','使用中'));c.append(el('span','mem-chev','›'));c.onclick=()=>{editing=m.id;draft=JSON.parse(JSON.stringify(m));draft.dirty=false;render()};b.append(c)});
}
function renderEdit(b,head){
  const d=draft,isCur=d.id===db.current;head.textContent=editing==='new'?'新面具':(d.name||'面具');const mark=()=>{d.dirty=true};
  const top=el('div','wd-card-flat mk-top');const av=face(d,'mk-avatar big');av.onclick=()=>pick(src=>{d.avatar=src;mark();render()},256);av.setAttribute('role','button');av.title='点击更换头像';
  const tr=el('div','mk-top-side');const nm=el('input','mem-input');nm.maxLength=20;nm.placeholder='名字';nm.value=d.name||'';nm.oninput=()=>{d.name=nm.value;mark()};tr.append(nm);
  const r=el('div','wd-row');const ch=el('button','wb-btn ghost mem-small','换头像');ch.type='button';ch.onclick=()=>pick(src=>{d.avatar=src;mark();render()},256);r.append(ch);if(d.avatar){const rm=el('button','wb-btn ghost mem-small','去掉头像');rm.type='button';rm.onclick=()=>{d.avatar='';mark();render()};r.append(rm)}
  tr.append(r);if(isCur)tr.append(el('small','mk-cur','使用中 · 头像和名字与通讯「我」互通'));top.append(av,tr);b.append(top);
  const main=el('div','wd-card-flat');main.append(el('div','mem-h','描述（最重要）'));const ds=el('textarea','mem-input');ds.rows=5;ds.maxLength=3000;ds.placeholder='用几句话写下你是谁：性格、处境、你和角色之间的事……';ds.value=d.desc||'';ds.oninput=()=>{d.desc=ds.value;mark()};main.append(ds);b.append(main);
  const more=el('div','wd-card-flat');more.append(el('div','mem-h','更多设定（不填也可以）'));
  FIELDS.forEach(([k,n,ph])=>{const l=el('label','wd-slot');l.append(el('span','wd-slot-name',n));const t=el('textarea','mem-input');t.rows=k==='story'||k==='look'?3:1;t.maxLength=800;t.placeholder=ph||n;t.value=(d.fields||{})[k]||'';t.oninput=()=>{d.fields=d.fields||{};d.fields[k]=t.value;mark()};l.append(t);more.append(l)});
  b.append(more);
  const rf=el('div','wd-card-flat');rf.append(refEditor(d,mark));b.append(rf);
  const act=el('div','wd-row');const sv=el('button','wb-btn','保存');sv.type='button';
  sv.onclick=()=>{const m={id:d.id,name:(d.name||'').trim().slice(0,20)||'我',avatar:d.avatar||'',desc:(d.desc||'').trim(),fields:Object.fromEntries(Object.entries(d.fields||{}).filter(([,v])=>String(v).trim()).map(([k,v])=>[k,String(v).trim()])),refs:(d.refs||[]).slice(0,MAX_REFS),face:d.face||''};
    const i=db.list.findIndex(x=>x.id===m.id);if(i>=0)db.list[i]=m;else db.list.push(m);if(!save())return;if(m.id===db.current)pushToProfile();editing=null;draft=null;render()};act.append(sv);
  if(!isCur&&editing!=='new'){const use=el('button','wb-btn ghost','使用这个面具');use.type='button';use.onclick=()=>{syncFromProfile();db.current=d.id;save();pushToProfile();editing=null;draft=null;render()};act.append(use)}
  if(!isCur&&editing!=='new'){const del=el('button','wb-btn ghost','删除');del.type='button';del.onclick=()=>{if(!confirm(`删除面具「${d.name||''}」？`))return;db.list=db.list.filter(x=>x.id!==d.id);save();editing=null;draft=null;render()};act.append(del)}
  b.append(act);
}
// 通讯「我」点头像也能换（和使用中的面具互通）
document.addEventListener('click',e=>{const f=e.target.closest('#commContent .comm-profile .comm-face');if(!f)return;e.preventDefault();pick(src=>{const p=P();p.avatar=src;syncFromProfile();if(typeof commPersist==='function')commPersist();if(typeof renderComm==='function')renderComm()},256)});
window.snowMasks={list:()=>{ensure();return db.list.map(m=>({id:m.id,name:m.name}))},current:()=>cur().id,get:id=>db.list.find(m=>m.id===id)||null,inject,refs:()=>{const m=cur();return {refs:m.refs||[],face:m.face||''}}};
if(/[?&]preview=/.test(location.search))return;
function start(){ensure();syncFromProfile();const s=sc();if(!s)return;build();new MutationObserver(()=>{if(s.classList.contains('active')&&!editing)render()}).observe(s,{attributes:true,attributeFilter:['class']})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
