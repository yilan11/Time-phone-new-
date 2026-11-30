/* 雪落机 · 衣柜
   两个衣柜：user（默认）和 char。每件衣服：封面图（不传就空白）、名字、整体描述、按部位拆分。
   分类：两个衣柜各有自己的分类，都可以绑定——
     user 衣柜的分类：绑定「所有面具（全局）」或某几个面具；
     char 衣柜的分类：绑定一个或多个角色。
   「全局」= 所有角色都能读取。点分类可以看里面的衣服；衣服可以「移动到」或「复制到」别的分类。
   可以导入 JSON / DOCX / TXT 的衣服资料。数据：snowfall-wardrobe-v1。 */
(function(){
const KEY='snowfall-wardrobe-v1';
const $=id=>document.getElementById(id);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const SLOTS=[['hat','帽子'],['hair','发饰'],['top','上衣'],['coat','外套'],['dress','裙子'],['pants','裤子'],['socks','袜子'],['shoes','鞋子'],['acc','挂饰'],['hand','手持物'],['other','其他']];
let db={items:[],cats:[]},storageReadable=true;
try{
  const raw=localStorage.getItem(KEY);
  if(raw!==null){
    const v=JSON.parse(raw);
    if(!v||typeof v!=='object'||Array.isArray(v)||!Array.isArray(v.items)||
       (v.cats!==undefined&&!Array.isArray(v.cats))||
       v.items.some(x=>!x||typeof x!=='object'||Array.isArray(x))||
       (v.cats||[]).some(x=>!x||typeof x!=='object'||Array.isArray(x)||
         (x.roles!==undefined&&!Array.isArray(x.roles))))throw new Error('invalid wardrobe storage');
    db={items:v.items,cats:v.cats||[]};
  }
}catch{storageReadable=false}
if(storageReadable)db.cats.forEach(c=>{if(!c.owner)c.owner='char';if(!Array.isArray(c.roles))c.roles=[]});
function save(){if(!storageReadable){alert('原始衣柜数据无法读取，已暂停保存以保护旧数据。请先导出备份，再修复或明确重置这份数据。');return false}try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{alert('衣柜保存失败：存储空间不足（封面图可以换小一点）。');return false}}
const roles=()=>{try{return (window.snowfallCommRead?window.snowfallCommRead.contacts():[]).filter(c=>!c.group).map(c=>({id:c.id,name:c.name}))}catch{return[]}};
// 面具（user 的不同身份）。面具 App 还没做好时，只有「当前的我」。
const masks=()=>{try{const l=window.snowMasks&&window.snowMasks.list&&window.snowMasks.list();if(Array.isArray(l)&&l.length)return l}catch{}const me=(window.snowfallCommRead&&window.snowfallCommRead.profile().name)||'我';return [{id:'me',name:me+'（当前的我）'}]};
const currentMask=()=>{try{return (window.snowMasks&&window.snowMasks.current&&window.snowMasks.current())||'me'}catch{return 'me'}};
const catsOf=o=>db.cats.filter(c=>c.owner===o);
const catName=id=>!id||id==='global'?'全局':((db.cats.find(c=>c.id===id)||{}).name||'已删除的分类');
function bindText(c){if(c.owner==='user'){if(c.all)return '所有面具';const ms=masks();return c.roles.length?c.roles.map(id=>(ms.find(m=>m.id===id)||{}).name||'?').join('、'):'未绑定'}const rs=roles();return c.roles.length?c.roles.map(id=>(rs.find(r=>r.id===id)||{}).name||'?').join('、'):'未绑定'}

/* ---------- 给 AI 用 ---------- */
function canSee(it,roleId){const cat=it.cat||'global';if(cat==='global')return true;const c=db.cats.find(x=>x.id===cat);if(!c)return false;
  if(it.owner==='char')return c.roles.includes(roleId);return c.all||c.roles.includes(currentMask())}
function visible(roleId){return db.items.filter(it=>canSee(it,roleId))}
function describe(it){const parts=SLOTS.filter(([k])=>it.parts&&String(it.parts[k]||'').trim()).map(([k,n])=>n+'：'+String(it.parts[k]).trim());return `「${it.name||'未命名'}」${it.desc?'：'+String(it.desc).trim():''}${parts.length?'（'+parts.join('；')+'）':''}`}
function inject(roleId,limit=2500){
  if(!roleId)return'';const list=visible(roleId);if(!list.length)return'';
  const me=(window.snowfallCommRead&&window.snowfallCommRead.profile().name)||'用户';let out='';
  const add=(title,arr)=>{if(!arr.length)return;let t='\n'+title;for(const it of arr){const line='\n· '+describe(it);if(out.length+t.length+line.length>limit)break;t+=line}out+=t};
  add('你的衣柜（你可以穿这些，描写穿着时可以参考）：',list.filter(i=>i.owner==='char'));add(`${me}的衣柜（你知道${me}有这些衣服）：`,list.filter(i=>i.owner!=='char'));
  return out?'\n\n【衣柜，自然地参考，不要逐条复述】'+out:'';
}

/* ---------- 分类 ---------- */
function nextName(){let n=1;const names=new Set(db.cats.map(c=>c.name));while(names.has('新分类'+n))n++;return '新分类'+n}
function newCat(o){const v=prompt('分类名字（可以留空，留空就叫「'+nextName()+'」）','');if(v===null)return null;const c={id:uid(),owner:o,name:(v.trim()||nextName()).slice(0,20),roles:[],all:false};db.cats.push(c);save();bindSheet(c);return c.id}
function sheetBox(){const s=$('app-wardrobe');const sheet=el('div','wd-sheet');const panel=el('div','wd-sheet-panel');sheet.append(panel);s.append(sheet);sheet.onclick=e=>{if(e.target===sheet)sheet.remove()};return {sheet,panel}}
function bindSheet(c){
  // 编辑副本；只有「完成」才提交，点击遮罩或取消均丢弃更改。
  const draft=JSON.parse(JSON.stringify(c));
  const {sheet,panel}=sheetBox();const title=el('b','',`「${draft.name}」`);panel.append(title);
  if(draft.owner==='user'){
    panel.append(el('p','wb-tip','user 衣柜的分类：选「所有面具」就是全局，每个面具都能用；也可以只绑定某几个面具。被绑定的面具在聊天时，角色会知道这些衣服。'));
    const all=el('label','wd-check');const ai=el('input');ai.type='checkbox';ai.checked=!!draft.all;all.append(ai,el('span','','所有面具（全局）'));panel.append(all);
    const box=el('div');masks().forEach(m=>{const l=el('label','wd-check');const i=el('input');i.type='checkbox';i.checked=draft.roles.includes(m.id);i.disabled=ai.checked;i.onchange=()=>{draft.roles=i.checked?[...new Set([...draft.roles,m.id])]:draft.roles.filter(x=>x!==m.id)};l.append(i,el('span','',m.name));box.append(l)});panel.append(box);
    ai.onchange=()=>{draft.all=ai.checked;box.querySelectorAll('input').forEach(i=>i.disabled=ai.checked)};
    if(masks().length===1)panel.append(el('p','wb-tip','面具 App 做好以后，这里会列出你所有的面具。'));
  }else{
    panel.append(el('p','wb-tip','char 衣柜的分类：可以绑定一个或多个角色，只有绑定的角色能读取（看作 ta 自己的衣服）。'));
    const rs=roles();if(!rs.length)panel.append(el('p','wb-tip','通讯里还没有角色。'));
    rs.forEach(r=>{const l=el('label','wd-check');const i=el('input');i.type='checkbox';i.checked=draft.roles.includes(r.id);i.onchange=()=>{draft.roles=i.checked?[...new Set([...draft.roles,r.id])]:draft.roles.filter(x=>x!==r.id)};l.append(i,el('span','',r.name));panel.append(l)});
  }
  const row=el('div','wd-row');const rn=el('button','wb-btn ghost','改名');rn.type='button';rn.onclick=()=>{const v=prompt('新名字（留空用默认名字）',draft.name);if(v===null)return;draft.name=(v.trim()||nextName()).slice(0,20);title.textContent=`「${draft.name}」`};
  const del=el('button','wb-btn ghost','删除分类');del.type='button';del.onclick=()=>{if(!confirm(`删除分类「${draft.name}」？里面的衣服会移到「全局」。`))return;db.items.forEach(it=>{if(it.cat===c.id)it.cat='global'});db.cats=db.cats.filter(x=>x.id!==c.id);if(view.cat===c.id)view.cat='all';save();sheet.remove();render()};
  const cancel=el('button','wb-btn ghost','取消');cancel.type='button';cancel.onclick=()=>sheet.remove();
  const ok=el('button','wb-btn','完成');ok.type='button';ok.onclick=()=>{const before=JSON.parse(JSON.stringify(c));Object.assign(c,draft);if(save()){sheet.remove();render()}else Object.assign(c,before)};
  row.append(rn,del,cancel,ok);panel.append(row);
}
function pickCat(o,exclude,title,cb){const {sheet,panel}=sheetBox();panel.append(el('b','',title));
  const opts=[{id:'global',name:'全局'},...catsOf(o)].filter(c=>c.id!==exclude);
  opts.forEach(c=>{const b=el('button','wd-pick',c.name);b.type='button';b.onclick=()=>{sheet.remove();cb(c.id)};panel.append(b)});
  const n=el('button','wd-pick','＋ 新建分类');n.type='button';n.onclick=()=>{sheet.remove();const id=newCat(o);if(id)cb(id)};panel.append(n);
  const x=el('button','wb-btn ghost','取消');x.type='button';x.onclick=()=>sheet.remove();panel.append(x)}

/* ---------- 导入 JSON / DOCX / TXT ---------- */
const SLOT_ALIAS={hat:['帽子','帽','头饰'],hair:['发饰','发型','头发'],top:['上衣','衬衫','T恤','毛衣'],coat:['外套','大衣','夹克'],dress:['裙子','裙','连衣裙'],pants:['裤子','裤','下装'],socks:['袜子','袜'],shoes:['鞋子','鞋'],acc:['挂饰','配饰','饰品','项链','耳环','包'],hand:['手持物','手持','手拿'],other:['其他','备注']};
function slotOf(label){label=label.trim();for(const [k,arr] of Object.entries(SLOT_ALIAS))if(arr.some(a=>label===a||label.startsWith(a)))return k;return null}
function fromObj(o){if(!o||typeof o!=='object')return null;const name=String(o.name||o['名字']||o['名称']||o.title||'').trim();if(!name)return null;
  const parts={};const src=o.parts||o['部位']||o;for(const [k,v] of Object.entries(src||{})){const key=SLOTS.some(s=>s[0]===k)?k:slotOf(k);if(key&&typeof v==='string'&&v.trim())parts[key]=v.trim().slice(0,400)}
  return {name:name.slice(0,40),desc:String(o.desc||o.description||o['整体描述']||o['描述']||'').trim().slice(0,1500),parts,cover:typeof o.cover==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(o.cover)&&o.cover.length<800000?o.cover:''}}
function fromText(text){const items=[];let cur=null;const flush=()=>{if(cur&&cur.name)items.push(cur);cur=null};
  for(let line of text.split(/\n/)){line=line.trim();if(!line)continue;
    const m=line.match(/^([^:：]{1,8})[:：]\s*(.*)$/);
    if(m){const label=m[1].trim(),val=m[2].trim();
      if(/^(名字|名称|衣服|服装|套装)$/.test(label)){flush();cur={name:val.slice(0,40),desc:'',parts:{}};continue}
      if(!cur)cur={name:'',desc:'',parts:{}};
      if(/^(整体描述|描述|整体|风格)$/.test(label)){cur.desc=(cur.desc?cur.desc+'\n':'')+val;continue}
      const k=slotOf(label);if(k){cur.parts[k]=val.slice(0,400);continue}}
    if(/^[#【\[]|^第.{1,3}[套件]/.test(line)&&!m){flush();cur={name:line.replace(/^[#\s【\[]+|[】\]]$/g,'').slice(0,40),desc:'',parts:{}};continue}
    if(cur)cur.desc=(cur.desc?cur.desc+'\n':'')+line}
  flush();return items}
async function importFile(file){
  const n=file.name.toLowerCase();let list=[];
  if(n.endsWith('.json')){const j=JSON.parse(await file.text());const arr=Array.isArray(j)?j:Array.isArray(j.items)?j.items:[j];list=arr.map(fromObj).filter(Boolean)}
  else{const t=n.endsWith('.docx')?(await window.snowDocx.read(file)).text:await file.text();list=fromText(t)}
  if(!list.length)throw Error('没认出衣服。格式参考：每件写「名字：…」，再写「整体描述：…」「上衣：…」「裤子：…」这样一行一项。');
  const cat=view.cat!=='all'?view.cat:'global';
  list.forEach(it=>db.items.push({id:uid(),owner:view.owner,cat,name:it.name,cover:it.cover||'',desc:it.desc||'',parts:it.parts||{},at:Date.now()}));save();return list.length}
function exportJSON(){const items=db.items.filter(i=>i.owner===view.owner&&(view.cat==='all'||(i.cat||'global')===view.cat)).map(({name,desc,parts,cover})=>({name,desc,parts,cover}));
  const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'xueluo-wardrobe',items},null,1)],{type:'application/json'}));a.download=`衣柜-${view.owner}-${new Date().toISOString().slice(0,10)}.json`;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}

/* ---------- 界面 ---------- */
const view={owner:'user',cat:'all'};let cur=null,draft=null;
function sc(){return $('app-wardrobe')}
function build(){
  const s=sc();if(!s||s.dataset.built)return;s.dataset.built='1';
  s.innerHTML='<header><button class="back" aria-label="返回">‹</button><b>衣柜</b><button type="button" class="header-action wd-add">＋ 新衣服</button></header><div class="wb-body wd-body" id="wdBody"></div>';
  s.querySelector('.back').onclick=()=>{if(cur){if(draft&&draft.dirty&&!confirm('还没保存，确定返回吗？'))return;cur=null;draft=null;render()}else if(view.cat!=='all'){view.cat='all';render()}else if(typeof go==='function')go('home')};
  s.querySelector('.wd-add').onclick=()=>{cur='new';draft={id:uid(),owner:view.owner,cat:view.cat!=='all'?view.cat:'global',name:'',cover:'',desc:'',parts:{},dirty:false};render()};
}
async function shrink(file,max=720){const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.82)}finally{URL.revokeObjectURL(url)}}
function card(it){const b=el('button','wd-card');b.type='button';const cov=el('span','wd-cover');if(it.cover){const im=el('img');im.src=it.cover;im.alt='';cov.append(im)}
  b.append(cov,el('b','wd-name',it.name||'未命名'),el('small','wd-cat',catName(it.cat)));b.onclick=()=>{cur=it.id;draft=JSON.parse(JSON.stringify(it));draft.dirty=false;render()};return b}
function render(){
  build();const b=$('wdBody');if(!b)return;b.replaceChildren();
  if(!storageReadable)b.append(el('p','wb-tip','原始衣柜数据无法读取，已暂停保存以保护旧数据。请先到「设置 → 备份导入与导出」导出备份，再修复或明确重置这份数据。'));
  const head=sc().querySelector('header b');const addBtn=sc().querySelector('.wd-add');
  if(cur){addBtn.hidden=true;return renderDetail(b,head)}
  addBtn.hidden=false;
  const tabs=el('div','wb-tabs wd-tabs');[['user','user 的衣柜'],['char','char 的衣柜']].forEach(([k,n])=>{const t=el('button',view.owner===k?'on':'',n);t.type='button';t.onclick=()=>{view.owner=k;view.cat='all';render()};tabs.append(t)});
  if(view.cat!=='all'){ // 分类页
    const c=db.cats.find(x=>x.id===view.cat);head.textContent=c?c.name:'全局';
    const info=el('div','wd-card-flat wd-cat-info');info.append(el('b','',c?c.name:'全局'),el('small','',c?(view.owner==='user'?'绑定：':'绑定角色：')+bindText(c):'所有角色都能读取'));
    const r=el('div','wd-row');if(c){const set=el('button','wb-btn ghost mem-small','分类设置');set.type='button';set.onclick=()=>bindSheet(c);r.append(set)}
    const back=el('button','wb-btn ghost mem-small','返回全部');back.type='button';back.onclick=()=>{view.cat='all';render()};r.append(back);info.append(r);b.append(info);
  }else{head.textContent='衣柜';b.append(tabs);
    const cl=el('div','wd-cats');const add=(id,name,sub)=>{const x=el('button','wd-chip');x.type='button';x.append(el('b','',name),el('small','',sub));x.onclick=()=>{view.cat=id;render()};cl.append(x)};
    add('global','全局',view.owner==='user'?'所有面具':'所有角色');catsOf(view.owner).forEach(c=>add(c.id,c.name,bindText(c)));
    const n=el('button','wd-chip wd-chip-new','＋ 新分类');n.type='button';n.onclick=()=>{if(newCat(view.owner))render()};cl.append(n);
    b.append(el('div','mem-h','分类（点进去看里面的衣服）'),cl);
  }
  const io=el('div','wd-row');const lab=el('label','wb-btn ghost mem-small wd-file','导入 JSON / DOCX');const fi=el('input');fi.type='file';fi.accept='.json,.docx,.txt,application/json';lab.append(fi);
  fi.onchange=async()=>{const f=fi.files[0];fi.value='';if(!f)return;try{const n=await importFile(f);alert(`导入了 ${n} 件衣服。`);render()}catch(e){alert('导入失败：'+(e.message||e))}};
  const ex=el('button','wb-btn ghost mem-small','导出 JSON');ex.type='button';ex.onclick=exportJSON;io.append(lab,ex);b.append(io);
  const list=db.items.filter(it=>(it.owner||'user')===view.owner&&(view.cat==='all'||(it.cat||'global')===view.cat));
  if(!list.length){b.append(el('p','wd-empty','这里还没有衣服。点右上角「＋ 新衣服」，或者导入资料。'));return}
  const grid=el('div','wd-grid');list.slice().sort((x,y)=>(y.at||0)-(x.at||0)).forEach(it=>grid.append(card(it)));b.append(grid);
}
function renderDetail(b,head){
  const d=draft;head.textContent=cur==='new'?'新衣服':(d.name||'衣服');const mark=()=>{d.dirty=true};
  // 最上面：分类
  const top=el('div','wd-card-flat');top.append(el('div','mem-h','分类'));
  const sel=el('select','wd-select');const fillSel=()=>{sel.replaceChildren();[{id:'global',name:'全局'},...catsOf(d.owner)].forEach(c=>{const o=el('option','',c.id==='global'?'全局（'+(d.owner==='user'?'所有面具':'所有角色')+'都能读取）':c.name+' · '+bindText(c));o.value=c.id;sel.append(o)});const n=el('option','','＋ 新建分类…');n.value='__new';sel.append(n);sel.value=d.cat||'global'};
  fillSel();sel.onchange=()=>{if(sel.value==='__new'){const id=newCat(d.owner);if(id){d.cat=id;mark()}fillSel();return}d.cat=sel.value;mark()};top.append(sel);
  if(cur!=='new'){const r=el('div','wd-row');const mv=el('button','wb-btn ghost mem-small','移动到…'),cp=el('button','wb-btn ghost mem-small','复制到…');mv.type=cp.type='button';
    mv.onclick=()=>pickCat(d.owner,d.cat,'移动到哪个分类？（原分类里就没有了）',id=>{const it=db.items.find(x=>x.id===d.id);if(it){it.cat=id;save()}d.cat=id;fillSel();alert('已移动到「'+catName(id)+'」')});
    cp.onclick=()=>pickCat(d.owner,d.cat,'复制到哪个分类？（两边都会有）',id=>{const it=db.items.find(x=>x.id===d.id)||d;db.items.push({...JSON.parse(JSON.stringify(it)),id:uid(),cat:id,at:Date.now()});save();alert('已复制到「'+catName(id)+'」')});
    r.append(mv,cp);top.append(r)}
  b.append(top);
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
    const i=db.items.findIndex(x=>x.id===it.id);if(i>=0)db.items[i]=it;else db.items.push(it);if(save()){view.owner=it.owner;cur=null;draft=null;render()}};
  act.append(sv);
  if(cur!=='new'){const del=el('button','wb-btn ghost','删除');del.type='button';del.onclick=()=>{if(!confirm(`删除「${d.name||'这件衣服'}」？`))return;db.items=db.items.filter(x=>x.id!==d.id);save();cur=null;draft=null;render()};act.append(del)}
  b.append(act);
}
window.snowWardrobe={inject,visible};
if(/[?&]preview=/.test(location.search))return;
const watch=()=>{const s=sc();if(!s)return;build();new MutationObserver(()=>{if(s.classList.contains('active')&&!cur)render()}).observe(s,{attributes:true,attributeFilter:['class']})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
