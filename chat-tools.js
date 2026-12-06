/* 雪落机 · 聊天界面增强
   1. 像真实聊天 App：每条消息显示双方头像，气泡下面有时间；可选「已读 / 未读」。
   2. 右上角「⋯」打开「聊天设置」新页面：资料、记忆、已读未读开关、翻译（含粤语）。以后的新功能也放这里。
   3. 翻译：打开后 ta 的新消息自动翻译，译文显示在气泡下面。默认用副文字 API。
   每个角色单独设置：联系人 c.tr={on,lang,hide}、c.readReceipt。 */
(function(){
if(/[?&]preview=/.test(location.search))return;
const $=id=>document.getElementById(id);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const LANGS=['简体中文','繁體中文','粤语（广东话口语）','English','日本語','한국어','Français','Deutsch','Español','Русский','ภาษาไทย','Tiếng Việt'];
const isImg=s=>typeof s==='string'&&/^(data:image\/|https?:\/\/|blob:)/.test(s);
function avatar(src,name,cls){const a=el('span',cls);if(isImg(src)){const i=el('img');i.src=src;i.alt='';a.append(i)}else a.textContent=(src&&src.length<=2?src:(name||'?').slice(0,1));return a}

/* ---------- 翻译 ---------- */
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
  try{m.tr=await translate(m.text,c.tr.lang||'简体中文');m.trLang=c.tr.lang;commPersist();save();if(c.id===activeContact)renderMessages()}
  catch(e){if(window.snowLog)window.snowLog('翻译',e.message||String(e))}finally{busy.delete(key)}
}
const origMessage=message;
message=function(text,mine,replace){
  if(!origMessage(text,mine,replace))return false;
  if(!mine&&!String(text).startsWith('【演示回复】')){const c=chatContact();const m=state.messages.at(-1);if(c&&c.tr&&c.tr.on)translateMsg(c,m)}
  return true;
};

/* ---------- 角色消息：收藏 / 引用 ---------- */
let messageActionContext=null,feedbackTimer=null;
function openMessageActions(contact,entry){
 const dialog=$('chatMessageActionsDialog');
 if(!contact||chatBusy||!chatIsOpen()||contact!==chatContact()||!contact.messages.includes(entry)||entry.mine||dialog.open)return;
 messageActionContext={contact,entry};
 chatSetActions(false);chatClearTimer();dialog.showModal();
}
function bindRoleMessageActions(bubble,contact,entry){
 bubble.classList.add('chat-role-actionable');
 bubble.tabIndex=0;bubble.setAttribute('aria-haspopup','dialog');
 let timer=null,start=null;
 function cancel(){clearTimeout(timer);timer=null;start=null}
 bubble.addEventListener('pointerdown',e=>{
  cancel();if(!e.isPrimary||e.button!==0)return;
  start={x:e.clientX,y:e.clientY};
  timer=setTimeout(()=>{cancel();if(bubble.isConnected)openMessageActions(contact,entry)},500);
 });
 bubble.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)cancel()});
 for(const name of ['pointerup','pointercancel','pointerleave','lostpointercapture'])bubble.addEventListener(name,cancel);
 bubble.addEventListener('contextmenu',e=>{e.preventDefault();cancel();openMessageActions(contact,entry)});
 bubble.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '||(e.shiftKey&&e.key==='F10')){e.preventDefault();openMessageActions(contact,entry)}
 });
}
function initMessageActions(){
 const dialog=$('chatMessageActionsDialog'),feedback=$('chatActionFeedback');
 function take(){const selection=messageActionContext;messageActionContext=null;dialog.close();return selection}
 dialog.addEventListener('close',()=>{if(!dialog.open)messageActionContext=null});
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 $('chatFavoriteAction').onclick=()=>{
  const selection=take();if(!selection)return;
  const result=chatSaveFavorite(selection.contact,selection.entry);
  if(!result)return;
  clearTimeout(feedbackTimer);feedback.textContent=result==='exists'?'已在收藏中':'已收藏';feedback.hidden=false;
  feedbackTimer=setTimeout(()=>{feedback.hidden=true},1600);
 };
 $('chatQuoteAction').onclick=()=>{const selection=take();if(selection)chatSetQuote(selection.contact,selection.entry)};
}
/* ---------- 头像 + 时间 + 已读 ---------- */
const fmt=t=>{const d=new Date(t||Date.now()),now=new Date();const hm=d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  if(d.toDateString()===now.toDateString())return hm;const y=new Date(now);y.setDate(now.getDate()-1);if(d.toDateString()===y.toDateString())return '昨天 '+hm;
  return (d.getFullYear()===now.getFullYear()?'':d.getFullYear()+'/')+(d.getMonth()+1)+'/'+d.getDate()+' '+hm};
const origRender=renderMessages;
renderMessages=function(options){
  origRender(options);const c=chatContact();const box=$('messages');if(!box)return;const bubbles=[...box.querySelectorAll(':scope>.bubble')];
  const me=(typeof comm!=='undefined'&&comm.profile)||{};
  let lastTheirs=-1;state.messages.forEach((m,i)=>{if(!m.mine)lastTheirs=i});
  let prevTime=0;
  state.messages.forEach((m,i)=>{const b=bubbles[i];if(!b)return;
    if(m.mine&&String(m.text).startsWith('【虚拟红包】¥'))b.classList.add('chat-gift-bubble');
    if(m.mine&&typeof m.photoId==='string'){
      const src=chatPhotoSrc(m.photoId);
      if(src){const img=el('img','chat-message-photo');img.src=src;img.alt='已发送照片';b.prepend(img);b.classList.add('chat-photo-bubble')}
    }
    if(m.tr&&!m.mine&&!(c&&c.tr&&c.tr.hide)){const t=el('div','bubble-tr',m.tr);b.insertBefore(t,b.querySelector('small')||null)}
    if(!m.mine&&c)bindRoleMessageActions(b,c,m);
    const small=b.querySelector(':scope>small');if(small)small.remove();
    // 隔了 5 分钟以上，中间显示一行时间（真实聊天 App 的样子）
    if(!prevTime||(m.time||0)-prevTime>5*60*1000)box.insertBefore(el('div','msg-divider',fmt(m.time)),b);prevTime=m.time||prevTime;
    const row=el('div','msg-row'+(m.mine?' mine':''));const col=el('div','msg-col');box.insertBefore(row,b);
    const face=m.mine?avatar(me.avatar,me.name||'我','chat-face'):avatar(c&&c.avatar,c&&c.name,'chat-face');
    const meta=el('div','msg-meta');meta.append(el('span','msg-time',new Date(m.time||Date.now()).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})));
    if(m.mine&&c&&c.readReceipt){const read=i<lastTheirs||(i===state.messages.length-1&&false);meta.append(el('span','msg-read'+(read?' is-read':''),read?'已读':'未读'))}
    col.append(b,meta);row.append(face,col)});
  box.scrollTop=box.scrollHeight;
};

/* ---------- 聊天设置页（点右上角 ⋯ 进入） ---------- */
function screen(){let s=$('chatSettings');if(s)return s;s=el('section','screen');s.id='chatSettings';
  s.innerHTML='<header><button class="back" aria-label="返回聊天">‹</button><b>聊天设置</b></header><div class="wb-body cs-body" id="csBody"></div>';
  document.querySelector('.phone').append(s);s.querySelector('.back').onclick=()=>{go('chat');renderMessages()};return s}
function row(label,sub){const r=el('div','cs-row');const t=el('span','cs-text');t.append(el('b','',label));if(sub)t.append(el('small','',sub));r.append(t);return r}
function toggle(r,on,fn){const i=el('input');i.type='checkbox';i.className='cs-switch';i.checked=!!on;i.setAttribute('aria-label',r.querySelector('b').textContent);i.onchange=()=>fn(i.checked);r.append(i);return i}
function conversationSection(c,body){
  const card=el('div','cs-card');
  const controls=[];
  for(const [key,label] of [['muted','消息免打扰'],['pinned','置顶'],['specialCare','特别关心']]){
    const r=row(label);
    const input=toggle(r,chatConversationPreferences(c)[key],value=>{
      chatSaveConversationPreference(c,key,value);
      refresh();
    });
    controls.push([key,input]);card.append(r);
  }
  function refresh(){
    const prefs=chatConversationPreferences(c);
    controls.forEach(([key,input])=>{input.checked=prefs[key]});
  }
  body.append(card);
}
function replySection(c,body){
  const card=el('div','cs-card');
  const auto=row('自动回复');
  const interval=el('label','cs-row cs-interval');
  const seconds=el('input');
  seconds.type='number';seconds.min='1';seconds.max=String(CHAT_REPLY_MAX_SECONDS);seconds.step='1';
  seconds.inputMode='numeric';seconds.setAttribute('aria-label','回复时间间隔（秒）');
  const checked=toggle(auto,false,persist);
  function refresh(){
    const settings=chatReplySettings(c);
    checked.checked=settings.auto;
    seconds.value=settings.seconds;
    seconds.disabled=!settings.auto;
  }
  function persist(){
    if(seconds.value&&seconds.validity.valid){
      chatSaveReplySettings(c,{auto:checked.checked,seconds:seconds.valueAsNumber});
    }
    refresh();
  }
  seconds.addEventListener('change',persist);
  seconds.addEventListener('keydown',e=>{if(e.key==='Enter')seconds.blur()});
  interval.append(el('b','','回复时间间隔'),seconds,el('span','','秒'));
  card.append(auto,interval);
  body.append(el('h4','cs-h','回复'),card);
  refresh();
}
// Search is local to the current conversation; do not create or persist a search index.
function openHistorySearch(){
  const contactId=chatContact()?.id;
  if(!contactId)return;
  let s=$('chatHistorySearch');
  if(!s){
    s=el('section','screen');s.id='chatHistorySearch';
    s.innerHTML='<header><button class="back" type="button" aria-label="返回聊天设置">‹</button><b>搜索聊天记录</b></header><div class="scroll chat-history-body"><input id="chatHistoryQuery" type="search" aria-label="搜索聊天记录" placeholder="搜索聊天记录" autocomplete="off"><p id="chatHistoryStatus" role="status"></p><div id="chatHistoryResults"></div></div>';
    document.querySelector('.phone').append(s);
  }
  const input=$('chatHistoryQuery'),status=$('chatHistoryStatus'),results=$('chatHistoryResults');
  const pageSize=50;
  let ready=false,limit=pageSize,active=true;
  const current=()=>active&&s.classList.contains('active')&&chatContact()?.id===contactId;
  function refresh(){
    results.replaceChildren();
    if(!current())return;
    if(!ready){status.textContent='正在读取聊天记录…';return}
    if(window.snowfallCommStore.mode()==='blocked'){status.textContent='聊天记录暂时无法完整读取，请保留原数据。';return}
    const query=input.value.trim().toLocaleLowerCase();
    if(!query){status.textContent='输入关键词，搜索当前聊天记录。';return}
    const contact=chatContact(),messages=contact.messages;
    let count=0;
    for(let i=messages.length-1;i>=0;i--){
      const m=messages[i];
      if(!String(m?.text||'').toLocaleLowerCase().includes(query))continue;
      count++;
      if(count>limit)continue;
      const item=el('button','chat-history-result');item.type='button';
      const who=m.mine?'我':contact.name;
      item.append(el('span','chat-history-meta',who+' · '+fmt(m.time)),el('span','chat-history-text',m.text));
      item.onclick=()=>{
        if(!current()||window.snowfallCommStore.mode()==='blocked')return;
        const live=chatContact();
        const index=live.messages.indexOf(m);
        if(index<0||state.messages!==live.messages){refresh();return}
        active=false;
        go('chat');renderMessages({persist:false});
        const box=$('messages'),target=box.querySelectorAll(':scope>.msg-row')[index];
        if(target){
          box.scrollTop+=target.getBoundingClientRect().top-box.getBoundingClientRect().top-12;
          target.classList.add('chat-history-match');
          setTimeout(()=>target.classList.remove('chat-history-match'),1800);
        }
      };
      results.append(item);
    }
    status.textContent=count?'找到 '+count+' 条聊天记录':'没有匹配的聊天记录';
    if(count>limit){
      const more=el('button','chat-history-more','查看更多');more.type='button';
      more.onclick=()=>{limit+=pageSize;refresh()};results.append(more);
    }
  }
  input.value='';input.oninput=()=>{limit=pageSize;refresh()};
  s.querySelector('.back').onclick=()=>{active=false;open()};
  go('chatHistorySearch');refresh();
  // Wait for IndexedDB history hydration, not just the lightweight startup snapshot.
  Promise.resolve(window.snowfallCommStore.ready).then(()=>{
    if(!current())return;
    ready=true;refresh();
  },()=>{if(current())status.textContent='聊天记录读取失败，请保留原数据。'});
}
function open(){
  const c=chatContact();if(!c)return;const s=screen();const b=$('csBody');b.replaceChildren();
  const head=el('div','cs-card cs-head');head.append(avatar(c.avatar,c.name,'cs-avatar'));const ht=el('div','cs-text');ht.append(el('b','',c.name),el('small','',c.group?'群聊':(c.commId?'通讯号 '+c.commId:'本机角色')));head.append(ht);b.append(head);
  conversationSection(c,b);
  const historyCard=el('div','cs-card');
  const historyButton=el('button','cs-row cs-link chat-history-entry','搜索聊天记录');
  historyButton.type='button';historyButton.append(el('i','cs-chev','›'));historyButton.onclick=openHistorySearch;historyCard.append(historyButton);b.append(historyCard);
  replySection(c,b);
  // 资料
  const g1=el('div','cs-card');
  if(!c.group){const edit=row('编辑资料','名字、人设、头像');edit.classList.add('cs-link');edit.append(el('i','cs-chev','›'));edit.onclick=()=>commEditRole(c);g1.append(edit)}
  const mem=row('ta 的记忆','核心设定、记住的事、书签');mem.classList.add('cs-link');mem.append(el('i','cs-chev','›'));mem.onclick=()=>{if(window.snowMemory)window.snowMemory.open(c.id)};g1.append(mem);
  b.append(el('h4','cs-h','资料'),g1);
  // 显示
  const g2=el('div','cs-card');const rr=row('显示已读 / 未读','我发的消息下面显示 ta 有没有读');toggle(rr,c.readReceipt,v=>{c.readReceipt=v;commPersist()});g2.append(rr);
  b.append(el('h4','cs-h','显示'),g2);
  // 翻译
  const g3=el('div','cs-card');const tr=c.tr||{};
  const r1=row('翻译 ta 的消息','新消息自动翻译，译文显示在气泡下面');const sw=toggle(r1,tr.on,()=>persist());g3.append(r1);
  const r2=row('翻译成');const sel=el('select','cs-select');LANGS.forEach(l=>{const o=el('option','',l);o.value=l;sel.append(o)});const other=el('option','','其他语言或方言…');other.value='__other';sel.append(other);
  const curLang=tr.lang||'简体中文';if(!LANGS.includes(curLang)){const o=el('option','',curLang);o.value=curLang;sel.insertBefore(o,other)}sel.value=curLang;r2.append(sel);g3.append(r2);
  const r3=row('暂时隐藏译文');const hide=toggle(r3,tr.hide,()=>persist());g3.append(r3);
  const r4=row('翻译最近 10 条');r4.classList.add('cs-link');const tip=el('small','cs-tip','默认用副文字 API，没填就用主文字 API。');g3.append(r4,tip);
  function persist(){c.tr={on:sw.checked,lang:sel.value,hide:hide.checked};commPersist()}
  sel.onchange=()=>{if(sel.value==='__other'){const v=prompt('翻译成什么语言或方言？比如：闽南语、四川话、意大利语');if(v&&v.trim()){const o=el('option','',v.trim().slice(0,20));o.value=v.trim().slice(0,20);sel.insertBefore(o,other);sel.value=o.value}else sel.value=(c.tr&&c.tr.lang)||'简体中文'}persist()};
  r4.onclick=async()=>{if(r4.dataset.busy)return;if(!sw.checked){sw.checked=true;persist()}r4.dataset.busy='1';tip.textContent='正在翻译…';
    const list=c.messages.filter(m=>!m.mine&&!String(m.text).startsWith('【演示回复】')).slice(-10).filter(m=>!m.tr||m.trLang!==sel.value);
    try{for(const m of list){m.tr=await translate(m.text,sel.value);m.trLang=sel.value}commPersist();save();tip.textContent=list.length?`翻译好了 ${list.length} 条。`:'最近的消息都已经翻译过了。'}catch(e){tip.textContent='翻译失败：'+(e.message||e)}delete r4.dataset.busy};
  b.append(el('h4','cs-h','翻译'),g3);
  go('chatSettings');
}
/* One picker for the real device and the in-app album. */
function initPhotos(){
 const dialog=$('chatPhotoDialog'),file=$('chatPhotoFile'),preview=$('chatPhotoPreview'),confirm=$('chatPhotoConfirm'),hint=$('chatPhotoHint'),choices=$('chatPhotoChoices');
 let session=null,turn=0,picked=null;
 function valid(token){return token===turn&&dialog.open&&session&&(session.contact?chatIsOpen()&&session.contact===chatContact():$('app-album').classList.contains('active'))}
 function resetPreview(){picked=null;preview.hidden=true;preview.removeAttribute('src');confirm.disabled=true}
 function select(photo){picked=photo;preview.src=photo.src;preview.hidden=false;confirm.disabled=false;hint.textContent='已选照片，确认后保存。'}
 function tile(photo,action){
  const b=el('button','chat-photo-tile');b.type='button';b.setAttribute('aria-label','选择照片');
  const img=el('img');img.src=photo.src;img.alt='本机照片';img.loading='lazy';b.append(img);b.onclick=action;return b;
 }
 function showChoices(){
  choices.replaceChildren();
  const album=chatAlbumItems();
  if(album===null){hint.textContent='相册数据异常，未修改。';return}
  if(session?.contact)for(const photo of album.slice().reverse())choices.append(tile(photo,()=>{if(valid(turn)){turn++;select(photo)}}));
 }
 function renderAlbum(){
  const list=$('albumPhotos'),status=$('albumStatus');list.replaceChildren();
  const album=chatAlbumItems();
  if(album===null){status.textContent='相册数据异常，原始数据未修改。';return}
  status.textContent=album.length?'本机照片 · '+album.length+' 张':'还没有照片，点右上角添加。';
  for(const photo of album.slice().reverse())list.append(tile(photo,()=>open(null,false,photo)));
 }
 window.snowChatAlbum=Object.freeze({render:renderAlbum});
 function choose(camera){
  if(!valid(turn))return;
  turn++;resetPreview();
  if(camera)file.setAttribute('capture','environment');else file.removeAttribute('capture');
  file.value='';file.click();
 }
 function open(contact,camera,existing){
  if(dialog.open||commStarting||commRestoring||commPersistenceBlocked||commStorageUnreadable){return}
  if(contact&&(!chatIsOpen()||contact!==chatContact()||chatBusy))return;
  session={contact};turn++;resetPreview();file.value='';
  $('chatPhotoTitle').textContent=contact?'发送照片':'本机相册';
  confirm.textContent=contact?'发送照片':'保存照片';
  hint.textContent='选择手机照片或本机相册中的照片，确认后才保存。';
  chatSetActions(false);chatClearTimer();showChoices();dialog.showModal();
  if(existing)select(existing);
  if(camera)choose(true);
 }
 async function compress(f){
  if(!f||f.size>15*1024*1024||!/^image\//.test(f.type))throw Error('请选择不超过 15 MB 的图片。');
  const url=URL.createObjectURL(f);
  try{
   const image=new Image();image.src=url;await image.decode();
   if(!image.width||!image.height)throw Error('无法读取照片。');
   let edge=1024;
   while(edge>=256){
    const k=Math.min(1,edge/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*k));canvas.height=Math.max(1,Math.round(image.height*k));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.84,.66,.48]){
     const src=canvas.toDataURL('image/jpeg',quality);
     if(validChatPhotoSrc(src))return src;
    }
    edge=Math.floor(edge*.7);
   }
   throw Error('照片过大，请选择较小的图片。');
  }finally{URL.revokeObjectURL(url)}
 }
 file.onchange=async()=>{
  const token=++turn,f=file.files[0];file.value='';resetPreview();
  if(!f||!valid(token))return;
  hint.textContent='正在读取照片…';
  try{const src=await compress(f);if(valid(token))select({src})}
  catch(e){if(valid(token))hint.textContent=e.message||'无法读取照片。'}
 };
 $('chatPhotoDevice').onclick=()=>choose(false);
 $('chatPhotoCapture').onclick=()=>choose(true);
 $('chatCamera').onclick=()=>open(chatContact(),true);
 $('chatAlbum').onclick=()=>open(chatContact(),false);
 $('albumAdd').onclick=()=>open(null,false);
 $('chatPhotoCancel').onclick=()=>dialog.close();
 confirm.onclick=()=>{
  if(!picked||!valid(turn))return;
  if(chatCommitPhoto({contact:session.contact,src:picked.src,id:picked.id||''})){
   dialog.close();renderAlbum();
  }
 };
 dialog.addEventListener('close',()=>{if(dialog.open)return;turn++;session=null;resetPreview();choices.replaceChildren();file.value=''});
}
function initLocation(){
  const dialog=$('chatLocationDialog'),form=$('chatLocationForm'),field=$('chatLocationValue');
  const locate=$('chatLocationCurrent'),status=$('chatLocationStatus');
  let selected=null,turn=0;
  const valid=token=>token===turn&&dialog.open&&chatIsOpen()&&selected===chatContact();
  $('chatLocation').onclick=()=>{
    selected=chatContact();if(!selected||chatBusy)return;
    turn++;form.reset();locate.disabled=false;
    status.textContent='也可以手动填写虚构地点。定位仅在你主动点击时申请。';
    chatSetActions(false);chatClearTimer();dialog.showModal();
  };
  dialog.addEventListener('close',()=>{turn++;selected=null;locate.disabled=false});
  $('chatLocationCancel').onclick=()=>dialog.close();
  locate.onclick=()=>{
    if(!navigator.geolocation){status.textContent='浏览器不支持定位，请手动填写。';return}
    const token=++turn;locate.disabled=true;status.textContent='正在获取位置，请确认设备权限…';
    navigator.geolocation.getCurrentPosition(pos=>{
      if(!valid(token))return;
      field.value=pos.coords.latitude.toFixed(5)+', '+pos.coords.longitude.toFixed(5);
      locate.disabled=false;status.textContent='已填入经纬度，可编辑；尚未发送。';
    },()=>{
      if(!valid(token))return;
      locate.disabled=false;status.textContent='无法取得当前位置，请手动填写。';
    },{enableHighAccuracy:false,timeout:10000,maximumAge:0});
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const value=field.value.trim();
    if(!value||!valid(turn)||commStarting||commStorageUnreadable||commPersistenceBlocked)return;
    if(sendChatMessage('【位置】'+value)){dialog.close();$('chatPlus').focus()}
  };
}
function initActions(){
  const plus=$('chatPlus'),actions=$('chatActions'),dialog=$('chatGiftDialog'),form=$('chatGiftForm');
  const emoji=$('chatEmoji'),emojiPanel=$('chatEmojiPanel'),input=$('chatInput');
  const palette=['😀','😊','😂','🥰','😘','😳','😢','🥺','😴','😡','🤔','🙈','❤️','💗','✨','🌸','☁️','❄️','👍','🫶','🎉','🍰','🐱','🐰'];
  for(const symbol of palette){
    const item=el('button','chat-emoji-item',symbol);
    item.type='button';item.setAttribute('aria-label','插入 '+symbol);
    item.onclick=()=>{
      if(input.disabled||!chatIsOpen())return;
      const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
      if(input.value.length-(end-start)+symbol.length>input.maxLength)return;
      input.setRangeText(symbol,start,end,'end');
      input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    emojiPanel.append(item);
  }
  plus.addEventListener('click',()=>chatSetActions(actions.hidden));
  emoji.addEventListener('click',()=>{
    if(!input.disabled)chatSetComposerPanel(emojiPanel.hidden?'emoji':null);
  });
  $('chat').addEventListener('click',e=>{
    if(!actions.hidden&&!plus.contains(e.target)&&!actions.contains(e.target)&&!emoji.contains(e.target))chatSetActions(false);
    if(!emojiPanel.hidden&&!emoji.contains(e.target)&&!emojiPanel.contains(e.target)&&!plus.contains(e.target))chatSetActions(false);
  });
  $('chat').addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const opener=!actions.hidden?plus:!emojiPanel.hidden?emoji:null;
    if(opener){chatSetActions(false);opener.focus()}
  });
  initLocation();
  $('chatTransfer').onclick=()=>{
    const contact=chatContact();
    if(!contact||chatBusy)return;
    if(contact.group){commInfo('无法转账','虚拟钱包仅支持单聊角色。');return}
    chatSetActions(false);walletOpen('transfer',contact.id);
  };
  $('chatRegenerate').addEventListener('click',()=>{chatSetActions(false);regenerateChatReply()});
  $('chatGift').addEventListener('click',()=>{
    chatSetActions(false);
    chatClearTimer();
    form.reset();
    dialog.showModal();
  });
  $('chatGiftCancel').addEventListener('click',()=>{dialog.close();plus.focus()});
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const amount=$('chatGiftAmount').valueAsNumber;
    const greeting=$('chatGiftGreeting').value.trim()||'祝你今天开心';
    if(sendChatMessage('【虚拟红包】¥'+amount.toFixed(2)+'\n'+greeting)){
      dialog.close();
      plus.focus();
    }
  });
}
function init(){const b=$('chatEditRole');if(!b)return;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>';b.setAttribute('aria-label','聊天设置');b.classList.add('chat-more');b.onclick=open;initActions();initMessageActions();initPhotos();renderMessages()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.snowTranslate=translate;window.snowChatSettings=open;
})();
