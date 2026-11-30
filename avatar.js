/* 雪落机 · 头像 App
   · 头像库：你（使用中的面具）、每个面具、每个角色、每个群聊的头像都在这里换；换过的进「历史头像」，点一下换回去。和通讯、面具互通。
   · 裁剪：拖动、缩放，圆形或圆角方形显示，可加滤镜（黑白、暖色、冷色、柔焦、复古）。GIF 动图原样保存（不裁剪）。
   · 头像框：内置几款，也能上传透明 PNG 当框。你和每个角色分别设置。
   · 情头：把你和某个角色的头像配成一对，换上后角色下次回复会注意到。
   · 拍一拍：聊天里双击对方头像。后缀可以自定义；角色也可能拍你。
   · 在线状态：头像角上的小点。你的状态自己选；角色可以手动设，不设就按时间（深夜睡觉）。
   · 角色自主：每个角色单独开关「自己换头像 / 换网名 / 换简介」。
   数据：snowfall-avatars-v1；角色的网名、简介、状态、开关存在通讯联系人上（nick、bio、status、auto）。 */
(function(){
const KEY='snowfall-avatars-v1';
const $=id=>document.getElementById(id);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const isImg=s=>typeof s==='string'&&/^(data:image\/|https?:\/\/|blob:)/.test(s);
let db={hist:{},frames:{},shapes:{},couples:[],pat:{verb:'拍了拍',suffix:''},status:{me:'在线'}};
try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&typeof v==='object')db=Object.assign(db,v)}catch{}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch{alert('头像保存失败：存储空间不足（可以删掉一些历史头像）。');return false}}
const FRAMES=[['none','不戴'],['snow','雪花'],['star','星星'],['heart','爱心'],['ring','细线圈'],['double','双线'],['glow','光晕']];
const STATUS=[['在线','#7fbf9a'],['忙碌','#e3a35c'],['听歌中','#8fa8e0'],['学习中','#b39ad6'],['睡觉','#9aa7b4'],['隐身','']];
const FILTERS=[['none','原图',''],['gray','黑白','grayscale(1)'],['warm','暖色','sepia(.25) saturate(1.2) hue-rotate(-8deg)'],['cool','冷色','saturate(.9) hue-rotate(12deg) brightness(1.03)'],['soft','柔焦','blur(.6px) brightness(1.05) contrast(.92)'],['retro','复古','sepia(.45) contrast(.9) brightness(1.05)']];
const contacts=()=>{try{return comm.contacts}catch{return[]}};
const contact=id=>contacts().find(c=>c.id===id);
const PAT_VERBS=['拍了拍','捏了捏','戳了戳','摸了摸','揉了揉','抱了抱','亲了亲','蹭了蹭'];
// 我拍 ta：角色单独设置优先，没填就用通用设置。ta 拍我：用角色自己的设置。
function myPat(c){const v=(c&&c.myPatVerb||'').trim()||(db.pat.verb||'').trim()||'拍了拍';const sfx=c&&c.myPatSuffix!=null&&c.myPatSuffix!==''?c.myPatSuffix:(db.pat.suffix||'');return `（我${v}「${c?c.name:'ta'}」${sfx.trim()}）`}
function rolePat(c){const v=(c.patVerb||'').trim()||'拍了拍';return `（${c.name}${v}我${(c.patSuffix||'').trim()}）`}

/* ---------- 读写头像（互通） ---------- */
function getAvatar(who){if(who==='me')return (comm.profile||{}).avatar||'';if(who.startsWith('mask:')){const m=window.snowMasks&&window.snowMasks.get(who.slice(5));return m?m.avatar||'':''}const c=contact(who);return c?c.avatar||'':''}
function nameOf(who){if(who==='me')return (comm.profile||{}).name||'我';if(who.startsWith('mask:')){const m=window.snowMasks&&window.snowMasks.get(who.slice(5));return m?m.name:'面具'}const c=contact(who);return c?c.name:'?'}
function pushHist(who,src){if(!isImg(src))return;const h=db.hist[who]=(db.hist[who]||[]).filter(x=>x!==src);h.unshift(src);db.hist[who]=h.slice(0,12)}
function setAvatar(who,src,quiet){
  const old=getAvatar(who);if(isImg(old))pushHist(who,old);if(isImg(src))pushHist(who,src);
  if(who==='me'){if(src)comm.profile.avatar=src;else delete comm.profile.avatar;try{window.snowMasks&&window.snowMasks.syncFromProfile&&window.snowMasks.syncFromProfile()}catch{}}
  else if(who.startsWith('mask:')){window.snowMasks&&window.snowMasks.setAvatar&&window.snowMasks.setAvatar(who.slice(5),src)}
  else{const c=contact(who);if(c)c.avatar=src||c.name.slice(0,1)}
  save();if(typeof commPersist==='function')commPersist();if(!quiet){if(typeof renderComm==='function')renderComm();if(typeof renderMessages==='function'&&document.querySelector('#chat.active'))renderMessages()}
}

/* ---------- 装饰：框、形状、状态点 ---------- */
function statusOf(who){if(who==='me')return db.status.me||'在线';const c=contact(who);if(!c||c.group)return '';if(c.status)return c.status;const h=(window.snowTime?window.snowTime.now():new Date()).getHours();return h>=0&&h<7?'睡觉':'在线'}
function decorate(face,who){
  if(!face||!who)return face;face.dataset.who=who;
  const f=db.frames[who];face.classList.remove(...FRAMES.map(x=>'fr-'+x[0]),'fr-png');
  if(f&&f.type&&f.type!=='none'){face.classList.add(f.type==='png'?'fr-png':'fr-'+f.type);if(f.type==='png'&&isImg(f.png))face.style.setProperty('--fr-png',`url("${f.png}")`)}
  face.classList.toggle('shape-round',db.shapes[who]==='round');face.classList.toggle('shape-circle',db.shapes[who]==='circle');
  face.querySelector('.av-dot')?.remove();const st=statusOf(who);const col=(STATUS.find(s=>s[0]===st)||[])[1];if(col){const d=el('i','av-dot');d.style.background=col;d.title=st;face.append(d)}
  return face}
// 通讯列表的头像
if(typeof commFace==='function'){const prev=commFace;commFace=function(c){const a=prev(c);try{decorate(a,(c===comm.profile||(!c.id&&!c.group))?'me':c.id)}catch{}return a}}

/* ---------- 裁剪 ---------- */
function cropper(file,cb){
  if(file.type==='image/gif'){if(file.size>1.5*1024*1024){alert('GIF 动图不能超过 1.5MB。');return}const r=new FileReader();r.onload=()=>cb(r.result);r.readAsDataURL(file);return}
  const url=URL.createObjectURL(file);const img=new Image();img.onload=()=>open();img.onerror=()=>{URL.revokeObjectURL(url);alert('图片读取失败')};img.src=url;
  function open(){
    const s=document.querySelector('.screen.active')||document.body;const sheet=el('div','av-crop');const p=el('div','av-crop-panel');sheet.append(p);
    p.append(el('b','av-crop-title','裁剪头像'));
    const vp=el('div','av-crop-vp');const cv=document.createElement('canvas');cv.width=cv.height=280;vp.append(cv);p.append(vp);
    const zoom=el('input');zoom.type='range';zoom.min='1';zoom.max='4';zoom.step='0.01';zoom.value='1';zoom.className='av-zoom';zoom.setAttribute('aria-label','缩放');p.append(zoom);
    const fl=el('div','av-filters');let filter='';FILTERS.forEach(([k,n,f],i)=>{const b=el('button','av-chip'+(i?'':' on'),n);b.type='button';b.onclick=()=>{filter=f;fl.querySelectorAll('.av-chip').forEach(x=>x.classList.remove('on'));b.classList.add('on');draw()};fl.append(b)});p.append(fl);
    const row=el('div','wd-row');const cancel=el('button','wb-btn ghost','取消'),ok=el('button','wb-btn','用这张');cancel.type=ok.type='button';row.append(cancel,ok);p.append(row);
    const base=Math.max(280/img.width,280/img.height);let sc=1,ox=0,oy=0;
    const clamp=()=>{const w=img.width*base*sc,h=img.height*base*sc;ox=Math.min(0,Math.max(280-w,ox));oy=Math.min(0,Math.max(280-h,oy))};
    function draw(){const x=cv.getContext('2d');x.clearRect(0,0,280,280);x.filter=filter||'none';x.drawImage(img,ox,oy,img.width*base*sc,img.height*base*sc);x.filter='none'}
    ox=(280-img.width*base)/2;oy=(280-img.height*base)/2;draw();
    zoom.oninput=()=>{const ns=+zoom.value;const cx=140,cy=140;ox=cx-(cx-ox)*ns/sc;oy=cy-(cy-oy)*ns/sc;sc=ns;clamp();draw()};
    let drag=null;cv.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,ox,oy};cv.setPointerCapture(e.pointerId)};cv.onpointermove=e=>{if(!drag)return;ox=drag.ox+(e.clientX-drag.x);oy=drag.oy+(e.clientY-drag.y);clamp();draw()};cv.onpointerup=cv.onpointercancel=()=>drag=null;
    const close=()=>{sheet.remove();URL.revokeObjectURL(url)};cancel.onclick=close;
    ok.onclick=()=>{const out=document.createElement('canvas');out.width=out.height=320;const x=out.getContext('2d');x.filter=filter||'none';const k=320/280;x.drawImage(img,ox*k,oy*k,img.width*base*sc*k,img.height*base*sc*k);close();cb(out.toDataURL('image/webp',.88))};
    s.append(sheet);
  }
}
function pickFile(cb){const i=el('input');i.type='file';i.accept='image/*';i.onchange=()=>{const f=i.files[0];if(f)cropper(f,cb)};i.click()}

/* ---------- 聊天：拍一拍、情头提醒、角色自主改资料 ---------- */
function rolePool(c){const pool=[...(db.hist[c.id]||[])];try{if(c.profileId&&window.snowfallProfiles){const r=window.snowfallProfiles.refs(c.profileId);pool.push(...(r.refs||[]))}}catch{}return [...new Set(pool)].filter(isImg).slice(0,12)}
window.snowChatHooks=window.snowChatHooks||[];
window.snowChatHooks.push(id=>{const c=contact(id);if(!c||c.group||id==='kk')return '';let t='';
  t+=`\n\n【拍一拍】如果想像微信那样拍一拍对方（显示为「${rolePat(c).slice(1,-1)}」），可以在回复最前面单独一行写【拍一拍】。很少用，有理由才用。`;
  const a=c.auto||{};if(a.avatar||a.name||a.bio){const pool=rolePool(c);const can=[];if(a.name)can.push('【改网名：新网名】');if(a.bio)can.push('【改简介：新简介】');if(a.avatar&&pool.length>1)can.push(`【换头像：编号】（编号 1 到 ${pool.length}，是你现有的 ${pool.length} 张头像）`);
    if(can.length)t+=`\n\n【你的社交资料】网名：${c.nick||c.name}；简介：${c.bio||'（空）'}。你可以像真人一样，偶尔（很少，有理由时，比如心情变化、发生了什么事）修改自己的资料：在回复最后单独一行写 ${can.join('、')}。不改就不要写。`}
  if(c.pendingCouple){t+='\n\n【刚刚发生】对方把头像换成了和你配对的情侣头像，你也被换上了另一半。你注意到了，可以自然地提起或者调侃。';}
  return t});
function sysMsg(text,mine){innerMessage(text,mine);const m=state.messages.at(-1);if(m){m.sys=true;save&&save();commPersist&&commPersist();renderMessages()}}
const innerMessage=message;
message=function(text,mine){
  if(mine||typeof text!=='string')return innerMessage(text,mine);
  const c=contacts().find(x=>x.id===activeContact);if(c&&c.pendingCouple&&!text.startsWith('【演示回复】')){delete c.pendingCouple;commPersist()}
  if(!c||!text.includes('【'))return innerMessage(text,mine);
  const notes=[];let pat=false;
  let t=text.replace(/^\s*【拍一拍】\s*\n?/,()=>{pat=true;return ''});
  t=t.replace(/【改网名[:：]\s*([^】]{1,24})】/g,(m,v)=>{if(c.auto&&c.auto.name){c.nick=v.trim();notes.push(`「${c.name}」把网名改成了「${c.nick}」`)}return ''});
  t=t.replace(/【改简介[:：]\s*([^】]{1,80})】/g,(m,v)=>{if(c.auto&&c.auto.bio){c.bio=v.trim();notes.push(`「${c.name}」更新了简介：${c.bio}`)}return ''});
  t=t.replace(/【换头像[:：]\s*(\d{1,2})\s*】/g,(m,v)=>{if(c.auto&&c.auto.avatar){const pool=rolePool(c);const src=pool[+v-1];if(src&&src!==c.avatar){setAvatar(c.id,src,true);notes.push(`「${c.name}」换了新头像`)}}return ''});
  t=t.trim();
  if(pat)sysMsg(rolePat(c),false);
  if(t)innerMessage(t,mine);
  notes.forEach(n=>sysMsg(`（${n}）`,false));
  commPersist();
};
// 双击对方头像：拍一拍
let lastTap=0,lastTarget=null;
document.addEventListener('click',e=>{const f=e.target.closest('#chat .msg-row:not(.mine) .chat-face');if(!f)return;const now=Date.now();const key=f.dataset.who||'?';
  if(lastTarget===key&&now-lastTap<420){lastTap=0;lastTarget=null;const c=contact(activeContact);if(!c)return;
    if(typeof chatBusy!=='undefined'&&chatBusy)return;window.__snowPat=myPat(c);f.classList.add('av-shake');setTimeout(()=>f.classList.remove('av-shake'),500);
    const inp=document.getElementById('chatInput'),req=inp&&inp.required;if(inp)inp.required=false;document.getElementById('chatForm').requestSubmit();if(inp)inp.required=req}else{lastTap=now;lastTarget=key}});

/* ---------- App 界面 ---------- */
let view={tab:'all',who:null};
function sc(){return $('app-avatar')}
function build(){const s=sc();if(!s||s.dataset.built)return;s.dataset.built='1';
  s.innerHTML='<header><button class="back" aria-label="返回">‹</button><b>头像</b></header><div class="wb-body" id="avBody"></div>';
  s.querySelector('.back').onclick=()=>{if(view.who){view.who=null;render()}else if(view.tab==='couple-new'){view.tab='couple';render()}else go('home')}}
function face(who,cls='av-face'){const a=el('span',cls);const src=getAvatar(who);if(isImg(src)){const i=el('img');i.src=src;i.alt='';a.append(i)}else a.textContent=(src&&src.length<=2?src:nameOf(who).slice(0,1));return decorate(a,who)}
function render(){build();const b=$('avBody');if(!b)return;b.replaceChildren();const head=sc().querySelector('header b');
  if(view.who)return renderWho(b,head,view.who);head.textContent='头像';
  const tabs=el('div','wb-tabs');[['all','头像库'],['couple','情头'],['pat','拍一拍']].forEach(([k,n])=>{const t=el('button',view.tab===k||(k==='couple'&&view.tab==='couple-new')?'on':'',n);t.type='button';t.onclick=()=>{view.tab=k;render()};tabs.append(t)});b.append(tabs);
  if(view.tab==='all'){
    const add=(title,list)=>{if(!list.length)return;b.append(el('div','mem-h av-sec',title));const g=el('div','av-grid');list.forEach(([who,sub])=>{const c=el('button','av-card');c.type='button';c.append(face(who),el('b','',nameOf(who)),el('small','',sub));c.onclick=()=>{view.who=who;render()};g.append(c)});b.append(g)};
    add('我',[['me','使用中 · '+statusOf('me')]]);
    try{const ms=window.snowMasks?window.snowMasks.list():[];const cur=window.snowMasks&&window.snowMasks.current();add('其他面具',ms.filter(m=>m.id!==cur).map(m=>['mask:'+m.id,'面具']))}catch{}
    add('角色',contacts().filter(c=>!c.group).map(c=>[c.id,(c.nick&&c.nick!==c.name?'网名 '+c.nick+' · ':'')+statusOf(c.id)]));
    add('群聊',contacts().filter(c=>c.group).map(c=>[c.id,'群聊']));
  }else if(view.tab==='couple'||view.tab==='couple-new')renderCouple(b);
  else renderPat(b);
}
function renderWho(b,head,who){
  const isRole=!['me'].includes(who)&&!who.startsWith('mask:');const c=isRole?contact(who):null;head.textContent=nameOf(who);
  const top=el('div','wd-card-flat av-top');const big=face(who,'av-face big');top.append(big);
  const r=el('div','wd-row');const up=el('button','wb-btn','上传并裁剪');up.type='button';up.onclick=()=>pickFile(src=>{setAvatar(who,src);render()});r.append(up);top.append(r);
  top.append(el('p','wb-tip',who==='me'?'这就是通讯「我」和使用中面具的头像，三边互通。':isRole?'换了会同步到通讯里这个角色。':'这是面具的头像。'));b.append(top);
  // 历史
  const h=db.hist[who]||[];const hc=el('div','wd-card-flat');hc.append(el('div','mem-h','历史头像（点一下换回去，长按删除）'));
  if(!h.length)hc.append(el('p','wb-tip','还没有历史头像。'));const hg=el('div','av-hist');h.forEach(src=>{const x=el('button','av-hist-item');x.type='button';const i=el('img');i.src=src;i.alt='';x.append(i);if(src===getAvatar(who))x.classList.add('on');
    x.onclick=()=>{setAvatar(who,src);render()};let t;x.onpointerdown=()=>{t=setTimeout(()=>{if(confirm('从历史里删掉这张？')){db.hist[who]=(db.hist[who]||[]).filter(y=>y!==src);save();render()}},600)};x.onpointerup=x.onpointerleave=()=>clearTimeout(t);hg.append(x)});hc.append(hg);b.append(hc);
  // 形状 + 框
  const fc=el('div','wd-card-flat');fc.append(el('div','mem-h','显示形状'));const sh=el('div','wb-tabs');[['','默认'],['circle','圆形'],['round','圆角方形']].forEach(([k,n])=>{const t=el('button',(db.shapes[who]||'')===k?'on':'',n);t.type='button';t.onclick=()=>{if(k)db.shapes[who]=k;else delete db.shapes[who];save();render();renderAll()};sh.append(t)});fc.append(sh);
  fc.append(el('div','mem-h wd-gap','头像框'));const fg=el('div','av-frames');const curF=(db.frames[who]||{}).type||'none';
  FRAMES.forEach(([k,n])=>{const x=el('button','av-frame-opt'+(curF===k?' on':''));x.type='button';const demo=el('span','av-face mini');demo.textContent=nameOf(who).slice(0,1);if(k!=='none')demo.classList.add('fr-'+k);x.append(demo,el('small','',n));x.onclick=()=>{db.frames[who]={type:k};save();render();renderAll()};fg.append(x)});
  const png=el('button','av-frame-opt'+(curF==='png'?' on':''));png.type='button';const pd=el('span','av-face mini');pd.textContent='＋';png.append(pd,el('small','','上传 PNG'));
  png.onclick=()=>{const i=el('input');i.type='file';i.accept='image/png,image/webp';i.onchange=()=>{const f=i.files[0];if(!f)return;if(f.size>600*1024){alert('框图片不能超过 600KB。');return}const rd=new FileReader();rd.onload=()=>{db.frames[who]={type:'png',png:rd.result};save();render();renderAll()};rd.readAsDataURL(f)};i.click()};fg.append(png);
  fc.append(fg,el('p','wb-tip','想用 CSS 自己写框：主题 → 通讯 →「头像框」分区。'));b.append(fc);
  // 状态
  if(who==='me'||c){const stc=el('div','wd-card-flat');stc.append(el('div','mem-h','在线状态'));const sg=el('div','av-status');const cur=who==='me'?(db.status.me||'在线'):(c.status||'');
    const opts=who==='me'?STATUS:[['','自动（深夜睡觉）'],...STATUS];opts.forEach(([k,col])=>{const x=el('button','av-chip'+(cur===k?' on':''));x.type='button';if(col){const d=el('i','av-dot inline');d.style.background=col;x.append(d)}x.append(document.createTextNode(k||'自动（深夜睡觉）'));x.onclick=()=>{if(who==='me')db.status.me=k;else{if(k)c.status=k;else delete c.status;commPersist()}save();render();renderAll()};sg.append(x)});stc.append(sg);b.append(stc)}
  // 角色：网名、简介、自主开关
  if(c&&!c.group){const ac=el('div','wd-card-flat');ac.append(el('div','mem-h','网名和简介'));
    const nk=el('input','mem-input');nk.maxLength=24;nk.placeholder='网名（不填就用名字）';nk.value=c.nick||'';nk.onchange=()=>{c.nick=nk.value.trim();commPersist()};
    const bi=el('textarea','mem-input');bi.rows=2;bi.maxLength=80;bi.placeholder='简介 / 个性签名';bi.value=c.bio||'';bi.onchange=()=>{c.bio=bi.value.trim();commPersist()};ac.append(nk,bi);
    ac.append(el('div','mem-h wd-gap','让 ta 自己改（开了以后，ta 会偶尔自己改）'));const a=c.auto=c.auto||{};
    [['avatar','自己换头像','从 ta 的历史头像和档案里的角色图片中挑'],['name','自己换网名',''],['bio','自己换简介','']].forEach(([k,n,sub])=>{const row=el('div','cs-row');const tx=el('span','cs-text');tx.append(el('b','',n));if(sub)tx.append(el('small','',sub));const sw=el('input','cs-switch');sw.type='checkbox';sw.checked=!!a[k];sw.onchange=()=>{a[k]=sw.checked;commPersist()};row.append(tx,sw);ac.append(row)});
    ac.append(el('div','mem-h wd-gap','拍一拍样式 · 我拍 ta（不填就用通用设置）'));
    patEditor(ac,{verb:c.myPatVerb||'',suffix:c.myPatSuffix||''},'通用设置',(v,x)=>{c.myPatVerb=v;c.myPatSuffix=x;commPersist()},()=>myPat(c));
    ac.append(el('div','mem-h wd-gap','拍一拍样式 · ta 拍我'));
    patEditor(ac,{verb:c.patVerb||'',suffix:c.patSuffix||''},'拍了拍',(v,x)=>{c.patVerb=v;c.patSuffix=x;commPersist()},()=>rolePat(c));
    b.append(ac)}
}
function renderCouple(b){
  b.append(el('p','wb-tip','情头：上传一对头像，左边给你，右边给角色。换上后角色下次回复会注意到。'));
  (db.couples||[]).forEach(cp=>{const c=contact(cp.roleId);const row=el('div','wd-card-flat av-couple');const pair=el('div','av-pair');[cp.me,cp.role].forEach(src=>{const f=el('span','av-face');const i=el('img');i.src=src;i.alt='';f.append(i);pair.append(f)});
    row.append(pair,el('b','',(cp.name||'情头')+' · '+(c?c.name:'角色已删除')));const r=el('div','wd-row');const use=el('button','wb-btn mem-small','换上');use.type='button';use.disabled=!c;
    use.onclick=()=>{setAvatar('me',cp.me,true);setAvatar(cp.roleId,cp.role,true);c.pendingCouple=true;commPersist();renderComm&&renderComm();alert('换好了。下次和 ta 聊天，ta 会注意到。')};
    const del=el('button','wb-btn ghost mem-small','删除');del.type='button';del.onclick=()=>{if(!confirm('删除这对情头？'))return;db.couples=db.couples.filter(x=>x!==cp);save();render()};r.append(use,del);row.append(r);b.append(row)});
  const nw=el('div','wd-card-flat');nw.append(el('div','mem-h','新建一对'));const sel=el('select','wd-select');contacts().filter(c=>!c.group&&c.id!=='kk').forEach(c=>{const o=el('option','',c.name);o.value=c.id;sel.append(o)});
  const d={me:'',role:''};const pair=el('div','av-pair');const slot=(k,label)=>{const x=el('button','av-face big av-slot');x.type='button';x.textContent=label;x.onclick=()=>pickFile(src=>{d[k]=src;x.textContent='';x.replaceChildren();const i=el('img');i.src=src;i.alt='';x.append(i)});return x};
  pair.append(slot('me','我的'),slot('role','ta 的'));const nm=el('input','mem-input');nm.maxLength=16;nm.placeholder='名字（可不填）';
  const ok=el('button','wb-btn','保存这对');ok.type='button';ok.onclick=()=>{if(!d.me||!d.role){alert('两边都要上传。');return}if(!sel.value){alert('先在通讯里添加角色。');return}db.couples.push({id:Date.now().toString(36),roleId:sel.value,me:d.me,role:d.role,name:nm.value.trim()});save();render()};
  nw.append(el('small','wb-tip','给哪个角色'),sel,pair,nm,ok);b.append(nw)}
function patEditor(box,cur,verbHint,onSave,preview){
  const chips=el('div','av-status');const verb=el('input','mem-input');verb.maxLength=8;verb.placeholder='动作，比如 '+(verbHint||'拍了拍');verb.value=cur.verb;
  const sfx=el('input','mem-input');sfx.maxLength=20;sfx.placeholder='后缀，比如 的脸';sfx.value=cur.suffix;const pv=el('p','av-pat-demo');
  const upd=()=>{onSave(verb.value.trim(),sfx.value);pv.textContent=preview().replace(/^（|）$/g,'');chips.querySelectorAll('.av-chip').forEach(x=>x.classList.toggle('on',x.textContent===verb.value.trim()))};
  PAT_VERBS.forEach(v=>{const x=el('button','av-chip',v);x.type='button';x.onclick=()=>{verb.value=v;upd()};chips.append(x)});
  verb.oninput=sfx.oninput=upd;box.append(chips,verb,sfx,pv);upd()}
function renderPat(b){const c1=el('div','wd-card-flat');c1.append(el('div','mem-h','拍一拍'),el('p','wb-tip','在聊天里双击对方的头像，就会显示下面这句话，ta 会回应。ta 偶尔也会拍你。'));
  c1.append(el('div','mem-h wd-gap','通用样式 · 我拍 ta'));
  patEditor(c1,{verb:db.pat.verb==='拍了拍'?'':(db.pat.verb||''),suffix:db.pat.suffix||''},'拍了拍',(v,x)=>{db.pat.verb=v||'拍了拍';db.pat.suffix=x;save()},()=>myPat({name:'ta'}));
  c1.append(el('p','wb-tip','想对某个角色单独设置（比如只对 kk 用「捏了捏」），在头像库里点进那个角色。ta 拍你的样式也在那里改。'));b.append(c1)}
function renderAll(){try{renderComm&&renderComm()}catch{}try{if(document.querySelector('#chat.active'))renderMessages()}catch{}}
window.snowAvatar={decorate,setAvatar,getAvatar,statusOf,cropper};
if(/[?&]preview=/.test(location.search))return;
const watch=()=>{const s=sc();if(!s)return;build();new MutationObserver(()=>{if(s.classList.contains('active'))render()}).observe(s,{attributes:true,attributeFilter:['class']})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
