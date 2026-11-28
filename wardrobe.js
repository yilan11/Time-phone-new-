/* 雪落机 · 衣柜
   两个衣柜：user（默认）和 char。每件衣服：封面图（不传就空白）、名字、整体描述、按部位拆分（帽子、上衣、挂饰、手持物、裤子…）。
   分类：默认「全局」（所有角色都能读取）；也可以建局部分类（自定义名字，绑定角色），只有绑定的角色能读取。
   角色聊天时会读取它能看到的衣服。数据：snowfall-wardrobe-v1。 */
(function(){
const KEY='snowfall-wardrobe-v1';
const $=id=>document.getElementById(id);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const SLOTS=[['hat','帽子'],['hair','发饰'],['top','上衣'],['coat','外套'],['dress','裙子'],['pants','裤子'],['socks','袜子'],['shoes','鞋子'],['acc','挂饰'],['hand','手持物'],['other','其他']];
let db={items:[],cats:[]};
try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&Array.isArray(v.items))db={items:v.items,cats:Array.isArray(v.cats)?v.cats:[]}}catch{}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{alert('衣柜保存失败：存储空间不足（封面图可以换小一点）。');return false}}
const roles=()=>{try{return (window.comm&&window.comm.contacts||[]).filter(c=>!c.group).map(c=>({id:c.id,name:c.name}))}catch{return[]}};
const catName=id=>id==='global'||!id?'全局':((db.cats.find(c=>c.id===id)||{}).name||'已删除的分类');

/* ---------- 给 AI 用 ---------- */
function visible(roleId){return db.items.filter(it=>{if(!it.cat||it.cat==='global')return true;const c=db.cats.find(x=>x.id===it.cat);return c&&(c.roles||[]).includes(roleId)})}
function describe(it){const parts=SLOTS.filter(([k])=>it.parts&&String(it.parts[k]||'').trim()).map(([k,n])=>n+'：'+String(it.parts[k]).trim());return `「${it.name||'未命名'}」${it.desc?'：'+String(it.desc).trim():''}${parts.length?'（'+parts.join('；')+'）':''}`}
function inject(roleId,limit=2500){
  if(!roleId)return'';const list=visible(roleId);if(!list.length)return'';
  const me=(window.comm&&window.comm.profile&&window.comm.profile.name)||'用户';
  let out='',u=list.filter(i=>i.owner!=='char'),c=list.filter(i=>i.owner==='char');
  const add=(title,arr)=>{if(!arr.length)return;let t='\n'+title;for(const it of arr){const line='\n· '+describe(it);if(out.length+t.length+line.length>limit)break;t+=line}out+=t};
  add('你的衣柜（你可以穿这些，描写穿着时可以参考）：',c);add(`${me}的衣柜（你知道${me}有这些衣服）：`,u);
  return out?'\n\n【衣柜，自然地参考，不要逐条复述】'+out:'';
}

/* ---------- 界面 ---------- */
let owner='user',filter='all',cur=null,draft=null;
function sc(){return $('app-wardrobe')}
function build(){
  const s=sc();if(!s||s.dataset.built)return;s.dataset.built='1';
  s.innerHTML='<header><button class="back" aria-label="返回">‹</button><b>衣柜</b><button type="button" class="header-action wd-add">＋ 新衣服</button></header><div class="wb-body wd-body" id="wdBody"></div>';
  s.querySelector('.back').onclick=()=>{if(cur){if(draft&&draft.dirty&&!confirm('还没保存，确定返回吗？'))return;cur=null;draft=null;render()}else if(typeof go==='function')go('home')};
  s.querySelector('.wd-add').onclick=()=>{cur='new';draft={id:uid(),owner,cat:filter!=='all'?filter:'global',name:'',cover:'',desc:'',parts:{},dirty:false};render()};
}
async function shrink(file,max=720){const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(url)}}
function catSelect(value,onchange,withAll){const s=el('select','wd-select');if(withAll){const o=el('option','','全部分类');o.value='all';s.append(o)}
  const g=el('option','','全局（所有角色都能读取）');g.value='global';s.append(g);
  db.cats.forEach(c=>{const o=el('option','',c.name+((c.roles||[]).length?' · '+(c.roles||[]).map(id=>(roles().find(r=>r.id===id)||{}).name||'?').join('、'):' · 未绑定'));o.value=c.id;s.append(o)});
  const n=el('option','','＋ 新建分类…');n.value='__new';s.append(n);s.value=value;
  s.onchange=()=>{if(s.value==='__new'){const id=newCat();if(id){onchange(id);render()}else s.value=value;return}onchange(s.value)};return s}
function newCat(){const name=prompt('分类名字（比如：约会穿搭、校服）');if(!name||!name.trim())return null;const c={id:uid(),name:name.trim().slice(0,20),roles:[]};db.cats.push(c);save();editCat(c);return c.id}
function editCat(c){
  const list=roles();if(!list.length){alert('通讯里还没有角色，先去添加角色再来绑定。');return}
  const s=sc();const sheet=el('div','wd-sheet');const panel=el('div','wd-sheet-panel');
  panel.append(el('b','',`「${c.name}」绑定哪些角色？`),el('p','wb-tip','只有绑定的角色能读取这个分类里的衣服。'));
  list.forEach(r=>{const l=el('label','wd-check');const i=el('input');i.type='checkbox';i.checked=(c.roles||[]).includes(r.id);i.onchange=()=>{c.roles=c.roles||[];if(i.checked){if(!c.roles.includes(r.id))c.roles.push(r.id)}else c.roles=c.roles.filter(x=>x!==r.id)};l.append(i,el('span','',r.name));panel.append(l)});
  const row=el('div','wd-row');const rn=el('button','wb-btn ghost','改名');rn.type='button';rn.onclick=()=>{const v=prompt('新名字',c.name);if(v&&v.trim()){c.name=v.trim().slice(0,20);panel.querySelector('b').textContent=`「${c.name}」绑定哪些角色？`}};
  const del=el('button','wb-btn ghost','删除分类');del.type='button';del.onclick=()=>{if(!confirm(`删除分类「${c.name}」？里面的衣服会移到「全局」。`))return;db.items.forEach(it=>{if(it.cat===c.id)it.cat='global'});db.cats=db.cats.filter(x=>x!==c);if(filter===c.id)filter='all';if(draft&&draft.cat===c.id)draft.cat='global';save();sheet.remove();render()};
  const ok=el('button','wb-btn','完成');ok.type='button';ok.onclick=()=>{save();sheet.remove();render()};
  row.append(rn,del,ok);panel.append(row);sheet.append(panel);sheet.onclick=e=>{if(e.target===sheet){save();sheet.remove();render()}};s.append(sheet);
}
function render(){
  build();const b=$('wdBody');if(!b)return;b.replaceChildren();const head=sc().querySelector('header b');const addBtn=sc().querySelector('.wd-add');
  if(cur){addBtn.hidden=true;return renderDetail(b,head)}
  addBtn.hidden=false;head.textContent='衣柜';
  const tabs=el('div','wb-tabs wd-tabs');[['user','user 的衣柜'],['char','char 的衣柜']].forEach(([k,n])=>{const t=el('button',owner===k?'on':'',n);t.type='button';t.onclick=()=>{owner=k;render()};tabs.append(t)});b.append(tabs);
  const bar=el('div','wd-bar');bar.append(catSelect(filter,v=>{filter=v;render()},true));
  if(filter!=='all'&&filter!=='global'){const c=db.cats.find(x=>x.id===filter);if(c){const e=el('button','wb-btn ghost mem-small','分类设置');e.type='button';e.onclick=()=>editCat(c);bar.append(e)}}
  b.append(bar);
  const list=db.items.filter(it=>(it.owner||'user')===owner&&(filter==='all'||(it.cat||'global')===filter));
  if(!list.length){b.append(el('p','wd-empty',owner==='user'?'还没有衣服。点右上角「＋ 新衣服」添加。':'char 的衣柜还是空的。点右上角「＋ 新衣服」添加。'));return}
  const grid=el('div','wd-grid');
  list.slice().sort((x,y)=>(y.at||0)-(x.at||0)).forEach(it=>{const card=el('button','wd-card');card.type='button';const cov=el('span','wd-cover');if(it.cover){const im=el('img');im.src=it.cover;im.alt='';cov.append(im)}
    card.append(cov,el('b','wd-name',it.name||'未命名'),el('small','wd-cat',catName(it.cat)));card.onclick=()=>{cur=it.id;draft=JSON.parse(JSON.stringify(it));draft.dirty=false;render()};grid.append(card)});
  b.append(grid);
}
function renderDetail(b,head){
  const d=draft;head.textContent=cur==='new'?'新衣服':(d.name||'衣服');
  const mark=()=>{d.dirty=true};
  // 最上面：分类
  const top=el('div','wd-card-flat');top.append(el('div','mem-h','分类'));
  const row=el('div','wd-bar');row.append(catSelect(d.cat||'global',v=>{d.cat=v;mark()},false));
  const own=el('select','wd-select');[['user','放在 user 的衣柜'],['char','放在 char 的衣柜']].forEach(([k,n])=>{const o=el('option','',n);o.value=k;own.append(o)});own.value=d.owner||'user';own.onchange=()=>{d.owner=own.value;mark()};
  top.append(row,own,el('p','wb-tip','全局：所有角色都能读取。局部分类：只有绑定的角色能读取。'));b.append(top);
  // 封面
  const cv=el('div','wd-card-flat wd-cover-edit');const cov=el('span','wd-cover big');const paint=()=>{cov.replaceChildren();if(d.cover){const im=el('img');im.src=d.cover;im.alt='封面';cov.append(im)}else cov.append(el('span','wd-blank','空白封面'))};paint();
  const lab=el('label','wb-btn ghost mem-small wd-file','上传封面');const fi=el('input');fi.type='file';fi.accept='image/*';lab.append(fi);
  fi.onchange=async()=>{const f=fi.files[0];fi.value='';if(!f)return;try{d.cover=await shrink(f);mark();paint()}catch{alert('图片读取失败')}};
  const rm=el('button','wb-btn ghost mem-small','用空白');rm.type='button';rm.onclick=()=>{d.cover='';mark();paint()};
  const r2=el('div','wd-row');r2.append(lab,rm);cv.append(cov,r2);b.append(cv);
  // 名字 + 整体描述
  const main=el('div','wd-card-flat');main.append(el('div','mem-h','名字'));const nm=el('input','mem-input');nm.maxLength=40;nm.placeholder='比如：雪天的米白大衣';nm.value=d.name||'';nm.oninput=()=>{d.name=nm.value;mark()};main.append(nm);
  main.append(el('div','mem-h wd-gap','整体描述'));const ds=el('textarea','mem-input');ds.rows=4;ds.maxLength=1500;ds.placeholder='这一身整体是什么样子、什么风格、适合什么场合…';ds.value=d.desc||'';ds.oninput=()=>{d.desc=ds.value;mark()};main.append(ds);b.append(main);
  // 拆分部位
  const pc=el('div','wd-card-flat');pc.append(el('div','mem-h','拆分部位（不用的空着就行）'));
  SLOTS.forEach(([k,n])=>{const l=el('label','wd-slot');l.append(el('span','wd-slot-name',n));const t=el('textarea','mem-input');t.rows=1;t.maxLength=400;t.value=(d.parts||{})[k]||'';t.placeholder=n+'的样子';t.oninput=()=>{d.parts=d.parts||{};d.parts[k]=t.value;mark()};l.append(t);pc.append(l)});
  b.append(pc);
  const act=el('div','wd-row');const sv=el('button','wb-btn','保存');sv.type='button';
  sv.onclick=()=>{if(!String(d.name||'').trim()){alert('给这件衣服起个名字吧。');nm.focus();return}const it={id:d.id,owner:d.owner||'user',cat:d.cat||'global',name:d.name.trim().slice(0,40),cover:d.cover||'',desc:String(d.desc||'').trim(),parts:Object.fromEntries(Object.entries(d.parts||{}).filter(([,v])=>String(v).trim()).map(([k,v])=>[k,String(v).trim()])),at:Date.now()};
    const i=db.items.findIndex(x=>x.id===it.id);if(i>=0)db.items[i]=it;else db.items.push(it);if(save()){owner=it.owner;cur=null;draft=null;render()}};
  act.append(sv);
  if(cur!=='new'){const del=el('button','wb-btn ghost','删除');del.type='button';del.onclick=()=>{if(!confirm(`删除「${d.name||'这件衣服'}」？`))return;db.items=db.items.filter(x=>x.id!==d.id);save();cur=null;draft=null;render()};act.append(del)}
  b.append(act);
}
window.snowWardrobe={inject,visible};
const watch=()=>{const s=sc();if(!s)return;build();new MutationObserver(()=>{if(s.classList.contains('active')&&!cur)render()}).observe(s,{attributes:true,attributeFilter:['class']})};
if(/[?&]preview=/.test(location.search))return;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
