/* 聊天保留旧版数据；美化与相遇各自保存。 */
const KEY='little-phone-demo-v1';
const initial=()=>({messages:[{mine:false,text:'今天路过一家旧书店，看到一本夹着车票的书。忽然很想跟你讲。',time:Date.now()}],posts:[{id:'daily',type:'日常',text:'傍晚路过旧书店，门口的风铃响了好久。买了杯热的，坐着看了一会儿人来人往。',likes:0,liked:false,comments:[]},{id:'story',type:'剧情事件',text:'在一本旧书里发现了一张没有目的地的车票，背面写着：「明天六点，来车站。」\n我有点好奇。你觉得我该去看看吗？',likes:0,liked:false,comments:[],choice:null}],notices:[{text:'阿遥发来一条消息',target:'chat',read:false},{text:'阿遥发布了一条日常动态',target:'feed',read:false},{text:'有一件与旧书店有关的事等你回应',target:'feed',read:false}]});
let state;
let hasSavedDemoSnapshot=false;
// If communications storage is unreadable, freeze writes to the shared legacy app snapshot too.
// Startup fallback messages must never be persisted over the pre-existing snapshot.
let commStorageUnreadable=false;
try {
 const raw=localStorage.getItem(KEY),saved=JSON.parse(raw);
 hasSavedDemoSnapshot=Boolean(saved&&Array.isArray(saved.messages)&&Array.isArray(saved.posts)&&Array.isArray(saved.notices));
 state=hasSavedDemoSnapshot?saved:initial();
}catch{state=initial()}
const $=id=>document.getElementById(id);
function save(){if(commStorageUnreadable)return;try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){console.warn('本地保存失败：',e);alert('浏览器没有成功保存数据；关闭页面后可能丢失。')}}
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node}
function go(id){document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id===id));if(id==='chat'){state.notices.filter(n=>n.target==='chat').forEach(n=>n.read=true);renderNotices();save();$('messages').scrollTop=$('messages').scrollHeight}if(id==='encounter'){$('storyScroll').scrollTop=$('storyScroll').scrollHeight}if(id==='feed'){state.notices.filter(n=>n.target==='feed').forEach(n=>n.read=true);renderNotices();save()}}
document.querySelectorAll('[data-go]').forEach(b=>{b.addEventListener('click',()=>go(b.dataset.go));if(b.getAttribute('role')==='button')b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go(b.dataset.go)}})});
function clock(){const now=window.snowTime?window.snowTime.now():new Date();const time=now.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});$('clock').textContent=time;$('bigClock').textContent=time;$('homeDate').textContent=now.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}clock();setInterval(clock,30000);window.snowClock=clock;
function renderMessages(){const box=$('messages');box.replaceChildren();state.messages.forEach(m=>{const b=el('div','bubble'+(m.mine?' mine':''),m.text);b.append(el('small','',new Date(m.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})));box.append(b)});box.scrollTop=box.scrollHeight}
function message(text,mine){
 const entry={text,mine,time:Date.now()};
 const messages=state.messages;
 messages.push(entry);
 // The communications snapshot is authoritative. Do not publish or write the
 // legacy demo snapshot before its synchronous save has succeeded.
 if(!commPersist()){
  messages.pop();
  return false;
 }
 save();
 renderMessages({persist:false});
 return true;
}
const API_CONFIG_KEY='little-phone-api-v1';
const DEFAULT_API_CONFIG={enabled:false,base:'https://api.openai.com/v1',model:'',key:'',remember:false};
let apiConfig={...DEFAULT_API_CONFIG},apiStorageReadable=true;
function validApiConfig(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 if(value.enabled!==undefined&&typeof value.enabled!=='boolean')return false;
 if(value.base!==undefined&&typeof value.base!=='string')return false;
 if(value.model!==undefined&&typeof value.model!=='string')return false;
 if(value.key!==undefined&&typeof value.key!=='string')return false;
 if(value.remember!==undefined&&typeof value.remember!=='boolean')return false;
 if(value.enabled===true&&(!value.base||!value.model||typeof value.key!=='string'))return false;
 return true;
}
try{const raw=localStorage.getItem(API_CONFIG_KEY);if(raw!==null){const c=JSON.parse(raw);if(!validApiConfig(c))throw new Error('invalid API configuration');apiConfig={...apiConfig,...c}}}catch{apiStorageReadable=false}
let chatBusy=false;
let chatReplyTimer=null,chatComposing=false;
const chatAutoAttempted=new WeakSet();
const chatDrafts=new WeakMap();
const chatQuoteDrafts=new WeakMap();
// Album bytes are owned by communications, outside the pruned message tails.
const CHAT_PHOTO_LIMIT=240000,CHAT_ALBUM_LIMIT=1200000;
function validChatPhotoSrc(value){
 return typeof value==='string'&&value.length<=CHAT_PHOTO_LIMIT&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
function chatAlbumItems(){
 const album=comm.chatAlbum;
 if(album===undefined)return [];
 if(!Array.isArray(album)||!album.every(p=>p&&typeof p.id==='string'&&p.id&&Number.isFinite(p.time)&&validChatPhotoSrc(p.src))||new Set(album.map(p=>p.id)).size!==album.length)return null;
 return album.map(p=>({id:p.id,time:p.time,src:p.src}));
}
function chatPhotoSrc(id){
 if(typeof id!=='string')return '';
 return chatAlbumItems()?.find(p=>p.id===id)?.src||'';
}
function chatCommitPhoto({contact=null,src='',id=''}={}){
 if(commStarting||commRestoring||commStorageUnreadable||commPersistenceBlocked){
  commInfo('暂时无法保存照片','请等待通讯数据读取完成，或先备份原有数据。');return false;
 }
 if(contact&&(!chatIsOpen()||chatBusy||contact!==chatContact()||contact.messages!==state.messages))return false;
 if(!contact&&!$('app-album').classList.contains('active'))return false;
 const album=chatAlbumItems();
 if(!album){commInfo('相册数据无法读取','原相册未修改，请先备份数据。');return false}
 const old=comm.chatAlbum;
 let photo=id?album.find(p=>p.id===id):null;
 let added=false;
 if(id&&!photo)return false;
 if(!id){
  if(!validChatPhotoSrc(src)){commInfo('照片无法保存','图片格式无效或压缩后仍过大。');return false}
  photo=album.find(p=>p.src===src);
  if(!photo){
   if(album.reduce((n,p)=>n+p.src.length,0)+src.length>CHAT_ALBUM_LIMIT){
    commInfo('相册空间已满','当前版本的本机相册容量有限，原照片和聊天均未修改。');return false;
   }
   photo={id:globalThis.crypto?.randomUUID?.()||'photo-'+Date.now()+'-'+Math.random().toString(36).slice(2),src,time:Date.now()};
   comm.chatAlbum=[...(old||[]),photo];added=true;
  }
 }
 let entry;
 if(contact){
  let time=Date.now();
  while(contact.messages.some(m=>m.mine&&m.text==='【图片】'&&m.time===time))time++;
  entry={mine:true,text:'【图片】',photoId:photo.id,time};
  contact.messages.push(entry);
 }
 if(!added&&!entry)return true;
 if(!commPersist()){
  if(entry)contact.messages.pop();
  if(added){if(old===undefined)delete comm.chatAlbum;else comm.chatAlbum=old}
  return false;
 }
 if(contact){renderMessages({persist:false});chatSetActions(false);chatScheduleReply()}
 return true;
}
function chatQuoteText(text){
 const chars=Array.from(text);
 return chars.length>300?chars.slice(0,300).join('')+'…':text;
}
function chatRenderQuote(){
 const contact=chatContact(),quote=contact&&chatQuoteDrafts.get(contact);
 $('chatQuote').hidden=!quote;
 $('chatQuoteText').textContent=quote?contact.name+'：'+quote:'';
}
function chatSetQuote(contact,entry){
 if(chatBusy||!chatIsOpen()||contact!==chatContact()||!contact.messages.includes(entry)||entry.mine||typeof entry.text!=='string'||!entry.text.trim())return false;
 chatQuoteDrafts.set(contact,chatQuoteText(entry.text));
 chatSetActions(false);chatRenderQuote();$('chatInput').focus();
 return true;
}
function chatClearQuote(){
 const contact=chatContact();
 if(contact)chatQuoteDrafts.delete(contact);
 chatRenderQuote();
}
function validChatFavorite(entry){
 return !!entry&&typeof entry==='object'&&!Array.isArray(entry)&&typeof entry.text==='string'&&Number.isFinite(entry.time)&&Number.isFinite(entry.savedAt);
}
function chatSaveFavorite(contact,entry){
 if(!chatIsOpen()||contact!==chatContact()||!comm.contacts.includes(contact)||!contact.messages.includes(entry)||entry.mine||typeof entry.text!=='string'||!Number.isFinite(entry.time))return false;
 if(commStarting||commRestoring||commStorageUnreadable||commPersistenceBlocked){commInfo('暂时无法收藏','请等待通讯数据读取完成或先备份原有数据。');return false}
 const old=contact.chatFavorites;
 if(old!==undefined&&(!Array.isArray(old)||!old.every(validChatFavorite))){
  commInfo('收藏数据无法读取','原始收藏数据保持不变，请先备份。');return false;
 }
 if(old?.some(item=>item.time===entry.time&&item.text===entry.text))return 'exists';
 contact.chatFavorites=[...(old||[]),{text:entry.text,time:entry.time,savedAt:Date.now()}];
 if(commPersist())return 'saved';
 if(old===undefined)delete contact.chatFavorites;else contact.chatFavorites=old;
 return false;
}
function renderCommFavorites(){
 const box=$('commFavoritesList');box.replaceChildren();
 const entries=[];
 let invalid=false;
 for(const contact of comm.contacts){
  if(contact.chatFavorites===undefined)continue;
  if(!Array.isArray(contact.chatFavorites)||!contact.chatFavorites.every(validChatFavorite)){invalid=true;continue}
  for(const item of contact.chatFavorites)entries.push({name:contact.name,item});
 }
 if(invalid)box.append(el('p','hint','部分收藏数据无法读取，原始数据未修改。'));
 entries.sort((a,b)=>b.item.savedAt-a.item.savedAt);
 for(const {name,item} of entries){
  const card=el('article','chat-favorite-card');
  card.append(el('small','chat-favorite-meta',name+' · '+new Date(item.time).toLocaleString('zh-CN')),el('p','chat-favorite-text',item.text));
  box.append(card);
 }
 if(!entries.length&&!invalid)box.append(el('p','comm-empty','还没有收藏。长按角色的消息即可收藏。'));
}
const CHAT_REPLY_DEFAULTS=Object.freeze({auto:false,seconds:5});
const CHAT_REPLY_MAX_SECONDS=86400;
function chatReplySettings(contact){
 const value=contact?.replySettings;
 return {
  auto:typeof value?.auto==='boolean'?value.auto:CHAT_REPLY_DEFAULTS.auto,
  seconds:Number.isInteger(value?.seconds)&&value.seconds>=1&&value.seconds<=CHAT_REPLY_MAX_SECONDS
   ?value.seconds:CHAT_REPLY_DEFAULTS.seconds
 };
}
function chatSaveReplySettings(contact,next){
 if(!comm.contacts.includes(contact))return false;
 const previous=contact.replySettings;
 const existing=previous&&typeof previous==='object'&&!Array.isArray(previous)?previous:{};
 contact.replySettings={...existing,...chatReplySettings({replySettings:next})};
 if(commPersist())return true;
 if(previous===undefined)delete contact.replySettings;
 else contact.replySettings=previous;
 return false;
}
const CHAT_CONVERSATION_PREFERENCES=Object.freeze(['muted','pinned','specialCare']);
function chatConversationPreferences(contact){
 const value=contact?.conversationPreferences;
 return Object.fromEntries(CHAT_CONVERSATION_PREFERENCES.map(key=>[key,value?.[key]===true]));
}
function chatSaveConversationPreference(contact,key,value){
 if(!CHAT_CONVERSATION_PREFERENCES.includes(key)||typeof value!=='boolean'||!comm.contacts.includes(contact)||contact!==chatContact())return false;
 if(commStarting){commInfo('正在读取通讯数据','请等待聊天记录加载完成后重试。');return false}
 const old=contact.conversationPreferences;
 if(old!==undefined&&(!old||typeof old!=='object'||Array.isArray(old))){
  commInfo('会话设置无法读取','已保留原设置，请备份数据后再处理。');return false;
 }
 contact.conversationPreferences={...old,[key]:value};
 if(commPersist()){renderComm();return true}
 if(old===undefined)delete contact.conversationPreferences;
 else contact.conversationPreferences=old;
 return false;
}
function commHasUnread(contact){return !!contact.unread&&!chatConversationPreferences(contact).muted}
function chatContact(){return comm.contacts.find(c=>c.id===activeContact)}
function chatIsOpen(){return $('chat').classList.contains('active')}
function chatSetComposerPanel(panel){
 const box=$('messages');
 const followBottom=box.scrollHeight-box.clientHeight-box.scrollTop<=24;
 $('chatActions').hidden=panel!=='actions';
 $('chatEmojiPanel').hidden=panel!=='emoji';
 $('chatPlus').setAttribute('aria-expanded',String(panel==='actions'));
 $('chatEmoji').setAttribute('aria-expanded',String(panel==='emoji'));
 if(followBottom)box.scrollTop=box.scrollHeight;
}
function chatSetActions(open){chatSetComposerPanel(open?'actions':null)}
function chatRenderStatus(){
 let status=apiConfig.enabled?'AI 接口已启用':'演示模式 · 尚未启用接口';
 const tail=state.messages.at(-1);
 if(chatBusy)status='正在回复…';
 else if(chatIsOpen()&&tail?.mine){
  if(chatAutoAttempted.has(tail))status='回复未完成 · 可再点发送键';
  else status=chatReplySettings(chatContact()).auto?'等待自动回复…':'再点发送键让角色回复';
 }
 $('chatStatus').textContent=status;
}
function apiStatus(text){$('apiStatus').textContent=text;chatRenderStatus()}
function chatClearTimer(){
 clearTimeout(chatReplyTimer);
 chatReplyTimer=null;
}
function chatScheduleReply(){
 chatClearTimer();
 chatRenderStatus();
 if(!chatIsOpen()||document.hidden||chatComposing||chatBusy||$('chatGiftDialog').open||$('chatLocationDialog').open||$('chatMessageActionsDialog').open||$('chatPhotoDialog').open)return;
 const contact=chatContact(),tail=state.messages.at(-1);
 const settings=chatReplySettings(contact);
 if(!contact||!settings.auto||!tail?.mine||chatAutoAttempted.has(tail))return;
 chatReplyTimer=setTimeout(()=>{
  chatReplyTimer=null;
  if(chatIsOpen()&&!document.hidden&&contact===chatContact()&&tail===state.messages.at(-1)){
   void requestChatReply();
  }
 },settings.seconds*1000);
}
function sendChatMessage(text){
 if(!chatIsOpen()||chatBusy||commRestoring)return false;
 chatClearTimer();
 if(!message(text,true))return false;
 chatSetActions(false);
 chatScheduleReply();
 return true;
}
function restoreApiConfigRaw(raw,allowInvalidForRollback=false){
 let next={...DEFAULT_API_CONFIG},valid=true;
 if(raw!==null){
  if(typeof raw!=='string')return false;
  try{const parsed=JSON.parse(raw);if(!validApiConfig(parsed)){if(!allowInvalidForRollback)return false;valid=false}else next={...next,...parsed}}catch{if(!allowInvalidForRollback)return false;valid=false}
 }
 try{if(raw===null)localStorage.removeItem(API_CONFIG_KEY);else localStorage.setItem(API_CONFIG_KEY,raw)}catch{return false}
 apiStorageReadable=valid;apiConfig=valid?next:{...DEFAULT_API_CONFIG};
 $('apiForm').querySelector('button[type="submit"]').disabled=!valid;
 $('apiBase').value=apiConfig.base||'';
 $('apiModel').value=apiConfig.model||'';
 $('apiKey').value=apiConfig.key||'';
 $('rememberKey').checked=Boolean(apiConfig.remember);
 apiStatus(!valid?'原始文字 API 配置无法读取，已恢复原始字节并继续暂停保存。':apiConfig.enabled?'接口已启用；导入后尚未验证连接。':'尚未启用接口。');
 return true;
}
window.snowfallApiConfig=Object.freeze({
 restoreRaw:raw=>restoreApiConfigRaw(raw,false),
 restoreRawForRollback:raw=>restoreApiConfigRaw(raw,true)
});
$('apiBase').value=apiConfig.base;$('apiModel').value=apiConfig.model;$('apiKey').value=apiConfig.key;$('rememberKey').checked=apiConfig.remember;
apiStatus(apiConfig.enabled?'接口已启用；发送消息时才会请求，尚未验证连接。':'尚未启用接口。');
if(!apiStorageReadable){$('apiForm').querySelector('button[type="submit"]').disabled=true;apiStatus('原始文字 API 配置无法读取，已暂停保存以保护旧设置。请先导出备份，再通过明确重置或有效备份恢复。')}
$('apiForm').addEventListener('submit',e=>{e.preventDefault();if(!apiStorageReadable){apiStatus('原始文字 API 配置无法读取，已暂停保存以保护旧设置。请先导出备份，再明确重置或恢复。');return}if(chatBusy||storyBusy){apiStatus('请等待当前回复结束后再更改接口。');return}try{
const base=$('apiBase').value.trim().replace(/\/+$/,'');const url=new URL(base);if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw new Error('请使用 HTTPS 地址（本机地址可使用 HTTP）。');if(url.username||url.password||url.search||url.hash)throw new Error('地址不能包含账号、密码、查询参数或锚点。');
const model=$('apiModel').value.trim(),key=$('apiKey').value.trim(),remember=$('rememberKey').checked;if(!model||!key)throw new Error('请填写模型名称和 API Key。');
const next={enabled:true,base,model,key,remember};localStorage.setItem(API_CONFIG_KEY,JSON.stringify({...next,key:remember?key:''}));apiStorageReadable=true;$('apiForm').querySelector('button[type="submit"]').disabled=false;apiConfig=next;apiStatus('已启用。'+(remember?'密钥已明文保存在本机。':'密钥仅在本次页面有效，刷新后需要重新填写。')+' 尚未验证连接。');
}catch(err){apiStatus('未保存：'+err.message)}});
$('disableApi').addEventListener('click',()=>{if(chatBusy||storyBusy){apiStatus('请等待当前回复结束后再关闭接口。');return}try{localStorage.removeItem(API_CONFIG_KEY);apiStorageReadable=true;apiConfig={...DEFAULT_API_CONFIG};$('apiForm').querySelector('button[type="submit"]').disabled=false;$('apiBase').value=apiConfig.base;$('apiModel').value='';$('apiKey').value='';$('rememberKey').checked=false;apiStatus('已关闭接口并忘记密钥，恢复演示模式。')}catch{apiStatus('无法清除本机配置，请检查浏览器存储权限。')}});
$('chatForm').addEventListener('submit',e=>{
 e.preventDefault();
 if(chatComposing)return;
 const input=$('chatInput'),text=input.value.trim();
 const contact=chatContact(),quote=contact&&chatQuoteDrafts.get(contact);
 if(text){
  if(sendChatMessage(quote?'【引用】'+quote+'\n'+text:text)){input.value='';chatClearQuote()}
 }else if(quote)input.focus();
 else void requestChatReply();
});
$('chatInput').addEventListener('input',chatScheduleReply);
$('chatInput').addEventListener('compositionstart',()=>{chatComposing=true;chatClearTimer()});
$('chatInput').addEventListener('compositionend',()=>{chatComposing=false;chatScheduleReply()});
document.addEventListener('visibilitychange',chatScheduleReply);
window.addEventListener('pagehide',chatClearTimer);
$('chatGiftDialog').addEventListener('close',chatScheduleReply);
$('chatLocationDialog').addEventListener('close',chatScheduleReply);
$('chatMessageActionsDialog').addEventListener('close',chatScheduleReply);
$('chatPhotoDialog').addEventListener('close',chatScheduleReply);
$('chatQuoteCancel').addEventListener('click',chatClearQuote);

async function regenerateChatReply(){
 const selected=chatContact(),oldTail=state.messages.at(-1);
 await commStoreReady;
 if(commStorageUnreadable||commPersistenceBlocked||selected!==chatContact()||oldTail!==state.messages.at(-1))return;
 const tail=state.messages.at(-1);
 if(tail?.mine||!tail||!state.messages.some(m=>m?.mine)){
  commInfo('重新生成','先和角色聊一句，等角色回复后就可以重新生成。');
  return;
 }
 void requestChatReply(tail);
}
async function requestChatReply(replace=null){
 if(chatBusy||!chatIsOpen()||commRestoring)return;
 const contact=chatContact(),messages=state.messages,tail=messages.at(-1);
 if(!contact||!tail||(replace?tail!==replace:!tail.mine))return;
 chatClearTimer();
 if(!replace)chatAutoAttempted.add(tail);
 if(apiConfig.enabled&&!apiConfig.key){
  const prompt='请在设置中重新填写文字 API 密钥。';
  apiStatus(prompt);
  commInfo('无法回复',prompt);
  return;
 }
 const input=$('chatInput'),button=$('chatSend'),plus=$('chatPlus');
 chatSetActions(false);
 chatBusy=true;button.disabled=true;input.disabled=true;plus.disabled=true;apiStatus('正在请求 AI…');
 const controller=new AbortController();
 let timer;
 async function saveReply(reply){
  if(commRestoring||chatContact()!==contact||state.messages!==messages||messages.at(-1)!==tail)return false;
  if(replace){
   const target={contactId:contact.id,index:messages.length-1,time:replace.time,text:replace.text};
   const now=Date.now(),createdAt=now===replace.time?now+1:now;
   return await window.snowfallCommReply.deliver(contact.id,reply,createdAt,target)==='saved';
  }
  return message(reply,false);
 }
try{
if(!apiConfig.enabled){
 await new Promise(resolve=>setTimeout(resolve,350));
 await saveReply('【演示回复】我看到了你的消息。请在设置中连接 AI，启用真实回复。');
 return;
}
timer=setTimeout(()=>controller.abort(),window.snowMcp&&window.snowMcp.active()?150000:60000);
const endpoint=apiConfig.base.endsWith('/chat/completions')?apiConfig.base:apiConfig.base+'/chat/completions';
const context=replace?messages.slice(0,-1):messages;
const history=context.filter(m=>!m.text.startsWith('【演示回复】')).slice(-30).map(m=>({role:m.mine?'user':'assistant',content:m.text}));
const roleId=contact.id;
let systemPrompt='你在虚构小手机中扮演角色。'+(contact.persona||'温和自然的阿遥')+'。不要声称能在网页关闭后行动、看到现实环境或主动推送消息。';
try{if(window.snowWorld)systemPrompt+=window.snowWorld.inject(roleId,history.slice(-6).map(h=>h.content).join('\n'))}catch(e){console.warn('世界书读取失败',e)}
try{if(window.snowMasks&&roleId!=='kk')systemPrompt+=window.snowMasks.inject()}catch(e){console.warn('面具读取失败',e)}
try{if(window.snowWardrobe)systemPrompt+=window.snowWardrobe.inject(roleId)}catch(e){console.warn('衣柜读取失败',e)}
try{if(window.snowMemory)systemPrompt+=window.snowMemory.inject(roleId,'通讯',{prevAt:context.at(-2)?.time})}catch(e){console.warn('记忆读取失败',e)}
if(roleId==='kk'&&window.snowKKKnowledge)systemPrompt+=window.snowKKKnowledge;
if(roleId==='kk')systemPrompt+=`
用户问到雪落机美化时，按以下实际输入限制给出可手动复制的内容。未指定目标且无法判断时，问清是桌面、App 图标还是哪一种小组件。标注粘贴位置和保存步骤；不同输入框的片段分开。你只能给建议，不能声称自动修改或保存项目，也不能声称已发布或已替用户应用。
桌面：主题 → 桌面美化 → 全局主题 CSS → 配色与文字，最多 1600 字符，仅允许 --ice-text、--ice-muted、--ice-50、--ice-100、--ice-200、--ice-300、--ice-glass、--ice-border、--ice-dock、--theme-accent，值必须是颜色，不用渐变。标题（30 字）、小字（60 字）、纯色背景和统一图标底色属于独立控件。填好后点「保存桌面美化」。
App：在主题 → App 美化选中 App，仅改桌面图标，不改 App 内部页面。图标形态选「自定义代码」后填写「形态 CSS」，最多 1000 字符，仅允许 border-radius、clip-path；「图标内部 CSS」单独填写，最多 1600 字符，仅允许 color、background、background-color、background-image、border、border-color、border-style、box-shadow，背景可用纯色或渐变。页面专属的完整 CSS 文件不能粘贴到这些框。填好后点「保存当前 App 图标」。
普通小组件：打开组件编辑器，在「自定义风格 → 自定义 CSS」填写，最多 4000 字符，仅允许 background、background-color、background-image、background-size、background-position、background-repeat、color、border、border-color、border-width、border-style、border-radius、box-shadow、text-shadow、font-size、font-weight、font-family、letter-spacing、backdrop-filter、-webkit-backdrop-filter。需要图片时用上传控件，最后在编辑器保存。
大字组件不用 CSS：「大字内容」最多 120 字，只填文字；「文字颜色」用颜色控件（给 #RRGGBB 值）；「背景模式」选透明、纯色或图片，纯色填「背景颜色」，图片由用户上传，最后在编辑器保存。
用于粘贴的 CSS 只给“属性: 值;”，不要添加选择器、:root、大括号、引号、HTML、脚本、url()、var() 或外部链接。使用可识别的 CSS 值，比如六位十六进制色值；说明文字写在代码片段之外。`;
let reply;
if(window.snowMcp&&window.snowMcp.active()){
try{reply=await window.snowMcp.chat({endpoint,key:apiConfig.key,model:apiConfig.model,messages:[{role:'system',content:systemPrompt},...history],signal:controller.signal,onStatus:t=>{$('apiStatus').textContent=t;$('chatStatus').textContent=t}})}
catch(err){if(err.status)throw new Error(err.message+({401:'请检查密钥。',403:'请检查接口权限。',404:'请检查地址和模型名称。',429:'请求过多或额度不足。'}[err.status]||''));throw err}
}else{
// Partial replies are display-only. Persist the completed message once.
let live=null;const dropLive=()=>{if(live){live.remove();live=null}};
const onDelta=t=>{if(chatContact()!==contact||state.messages!==messages)return;clearTimeout(timer);timer=setTimeout(()=>controller.abort(),60000);const box=$('messages');if(!box)return;if(!live||!live.isConnected){live=el('div','bubble streaming');box.append(live)}live.textContent=t;box.scrollTop=box.scrollHeight};
const onStatus=t=>{$('apiStatus').textContent=t;if($('chatStatus'))$('chatStatus').textContent=t};
try{reply=await window.snowReply.complete({endpoint,key:apiConfig.key,model:apiConfig.model,messages:[{role:'system',content:systemPrompt},...history],signal:controller.signal,contactId:roleId,replace:replace?{index:messages.length-1,time:replace.time,text:replace.text}:null,onDelta,onStatus})}
catch(err){dropLive();if(err?.background){onStatus(err.message);return}if(err&&err.status)throw new Error('接口返回 HTTP '+err.status+'。'+({401:'请检查密钥。',403:'请检查接口权限。',404:'请检查地址和模型名称。',429:'请求过多或额度不足。'}[err.status]||'请检查服务商状态。'));throw err}
dropLive();if(reply===null){apiStatus('AI 回复成功。');return}
}
if(typeof reply!=='string'||!reply.trim())throw new Error('接口没有返回可显示的文字，请检查模型是否支持 Chat Completions。');
if(await saveReply(reply.trim())){
 apiStatus('AI 回复成功。');
 try{if(!replace&&window.snowMemory)window.snowMemory.after(roleId,'通讯',messages)}catch(e){console.warn(e)}
}
}catch(err){const reason=err.name==='AbortError'?'请求超时。':err instanceof TypeError?'网络请求失败，可能是跨域限制、地址错误或网络不可用。':err.message;apiStatus('回复失败：'+reason);alert('AI 回复失败：'+reason+'\n原有聊天消息已保留。')}finally{clearTimeout(timer);chatBusy=false;button.disabled=false;input.disabled=false;plus.disabled=false;chatRenderStatus()}
}
function renderPosts(){const box=$('posts');box.replaceChildren();state.posts.forEach(post=>{const card=el('article','card');const top=el('div','card-top');top.append(el('strong','','☁ 阿遥'),el('span','tag',post.type));card.append(top,el('p','',post.text));const like=el('button','action'+(post.liked?' selected':''),`♡ ${post.likes} 喜欢`);like.addEventListener('click',()=>{post.liked=!post.liked;post.likes+=post.liked?1:-1;save();renderPosts()});card.append(like);if(post.type==='剧情事件'){const yes=el('button','action'+(post.choice==='去看看'?' selected':''),'去看看');const no=el('button','action'+(post.choice==='先别去'?' selected':''),'先别去');[yes,no].forEach((btn,i)=>{btn.disabled=!!post.choice;btn.addEventListener('click',()=>{post.choice=i===0?'去看看':'先别去';state.notices.unshift({text:`你选择了「${post.choice}」；这段剧情待续（演示）`,target:'feed',read:false});save();renderPosts();renderNotices()});card.append(btn)});if(post.choice)card.append(el('div','comments',`你的选择：${post.choice} · 剧情待续`))}if(post.comments.length){const comments=el('div','comments');post.comments.forEach(c=>comments.append(el('div','',`你：${c}`)));card.append(comments)}const form=el('form','comment-form');const input=el('input');input.placeholder='写一条评论…';input.maxLength=500;input.required=true;const send=el('button','','评论');send.type='submit';form.append(input,send);form.addEventListener('submit',e=>{e.preventDefault();const text=input.value.trim();if(!text)return;post.comments.push(text);save();renderPosts()});card.append(form);box.append(card)})}
function renderNotices(){const box=$('notices');box.replaceChildren();$('badge').style.display=state.notices.some(n=>!n.read)?'block':'none';state.notices.forEach(n=>{const item=el('div','notice-item'+(!n.read?' unread':''),n.text);item.tabIndex=0;item.setAttribute('role','button');const open=()=>{n.read=true;save();renderNotices();go(n.target)};item.addEventListener('click',open);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});box.append(item)});if(!state.notices.length)box.append(el('p','','还没有通知'))}
$('reset').addEventListener('click',()=>{if(chatBusy){alert('请等当前回复结束后再清除。');return}if(!confirm('确定清除本机演示数据吗？此操作不可撤销。'))return;state=initial();save();if(window.commPersist)window.commPersist();renderAll();go('home')});
function renderAll(){renderMessages();renderPosts();renderNotices()}renderAll();
function persist(key,value,statusId){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{$(statusId).textContent='保存失败：浏览器存储空间不足或不允许保存，请先保留重要内容。';return false}}

// 相遇拥有独立的剧情设定与历史，使用设置页同一接口。
const STORY_KEY='little-phone-encounter-v1';
const storyDefault=()=>({config:{title:'旧书店的来信',persona:'阿遥，旧书店的年轻店主。温和、细心，说话自然，似乎知道车票的来历。',world:'初秋的傍晚，一座临海小城。旧书店里藏着一张没有目的地的车票，车站的钟停在六点。故事基调温柔、神秘，围绕探索与相遇展开。',opening:'风铃轻轻一响，你推开旧书店的门。\n\n柜台后的阿遥抬起头，将一本旧书推到你面前。一张泛黄的车票从书页间滑落。\n\n「你终于来了。」他停了一下，像是怕惊动某个秘密，「要听听这张车票的故事吗？」'},messages:[],demoStep:0});
let story=storyDefault(),storyBusy=false;
try{const v=JSON.parse(localStorage.getItem(STORY_KEY));if(v&&v.config&&['title','persona','world','opening'].every(k=>typeof v.config[k]==='string')&&Array.isArray(v.messages))story=v}catch{}
if(!story.messages.length)story.messages=[{mine:false,text:story.config.opening,time:Date.now()}];
function storySave(){return persist(STORY_KEY,story,'storyStatus')}
function storyMode(){return apiConfig.enabled?'AI 剧情 · 与聊天共用接口':'预设试玩 · 自定义行动仅记录，AI 模式可自由续写'}
function renderStory(){
 $('storyTitle').textContent=story.config.title;$('storyMode').textContent=storyMode();
 const box=$('storyMessages');box.replaceChildren();
 story.messages.forEach(m=>{const node=el('article','story-entry'+(m.mine?' mine':''));node.append(el('small','',m.mine?'你的行动':'故事 · '+(m.demo?'预设试玩':'叙事')),el('div','',m.text));box.append(node)});
 const choices=$('storyChoices');choices.replaceChildren();
 if(!apiConfig.enabled){['询问车票的来历','仔细观察四周'].forEach((text,i)=>{const btn=el('button','',text);btn.type='button';btn.disabled=storyBusy;btn.addEventListener('click',()=>advanceStory(text,i));choices.append(btn)})}
 $('storyScroll').scrollTop=$('storyScroll').scrollHeight;
}
function fillStoryConfig(){ $('storyTitleInput').value=story.config.title;$('storyPersona').value=story.config.persona;$('storyWorld').value=story.config.world;$('storyOpening').value=story.config.opening; }
$('storyToggle').addEventListener('click',()=>{const hidden=!$('storySettings').hidden;$('storySettings').hidden=hidden;$('storyToggle').setAttribute('aria-expanded',String(!hidden));if(hidden)renderStory()});
$('storyConfigForm').addEventListener('submit',e=>{e.preventDefault();if(storyBusy){$('storyStatus').textContent='请等当前剧情回复结束。';return}const config={title:$('storyTitleInput').value.trim(),persona:$('storyPersona').value.trim(),world:$('storyWorld').value.trim(),opening:$('storyOpening').value.trim()};if(Object.values(config).some(x=>!x)){alert('请完整填写剧本设定。');return}story.config=config;const ok=storySave();renderStory();if(ok)alert('设定已保存。角色与世界背景用于后续 AI 续写，开场白在重新开始时生效。')});
$('storyRestart').addEventListener('click',()=>{if(storyBusy)return;if(!confirm('将清除当前剧情，按已保存的设定重新开始。确定吗？'))return;story.messages=[{mine:false,text:story.config.opening,time:Date.now()}];story.demoStep=0;if(storySave())$('storyStatus').textContent='已按保存的剧本重新开始。';$('storySettings').hidden=true;$('storyToggle').setAttribute('aria-expanded','false');renderStory()});
const demoScenes=[
 ['阿遥将车票翻到背面，指了指那行褪色的小字。\n\n「它不是去某个地方的票，」他说，「它会带人回到一件没来得及完成的事。」\n\n窗外，远处车站的钟忽然响了一声。','你扫过书架，发现所有旧书的书脊上都有同一个小小印记：一轮月亮。\n\n阿遥注意到你的视线，将柜台上的台灯转向一张旧合照。「照片里的车站，你见过吗？」'],
 ['「上一位拿到车票的人，留下了这封信。」阿遥从抽屉里取出信封，封口一直没有拆开。\n\n信上只有一句话：请陪我去车站。你愿意与他一起出门吗？','你走到窗前，玻璃映出一座陌生站台。回头看去，身后仍是安静的书店。\n\n阿遥拿起外套。「看来它已经选好时间了。」'],
 ['你们走出书店，沿着海边的石板路来到车站。停在六点的钟，第一次向前走了一格。\n\n阿遥把信交到你手中。「接下来的故事，由你决定。」\n\n【预设试玩结束】连接 AI 后，可根据你的行动继续写下去。','书架尽头传来纸张翻动的声音，一本空白的书自己翻开。第一页慢慢浮现出你刚才说过的话。\n\n【预设试玩结束】连接 AI 后，可根据你的行动继续写下去。']
];
async function advanceStory(text,choice){
 if(storyBusy||!text.trim())return;
 if(apiConfig.enabled&&!apiConfig.key){$('storyStatus').textContent='请在设置中重新填写密钥并保存。';go('settings');return}
 if(!apiConfig.enabled&&story.demoStep>=demoScenes.length){$('storyStatus').textContent='本段预设试玩已结束，请连接 AI，或在剧本中重新开始。';return}
 story.messages.push({mine:true,text:text.trim(),time:Date.now()});$('storyInput').value='';storySave();
 if(!apiConfig.enabled){const step=Number(story.demoStep)||0;const scene=demoScenes[step][choice===1?1:0];story.messages.push({mine:false,text:scene,demo:true,time:Date.now()});story.demoStep=step+1;const ok=storySave();renderStory();if(ok)$('storyStatus').textContent='预设试玩 '+story.demoStep+'/3 · 不是 AI 回复；自由输入仅记录，随后播放固定片段。';return}
 storyBusy=true;const button=$('storyForm').querySelector('button');button.disabled=true;$('storyInput').disabled=true;$('storyRestart').disabled=true;renderStory();$('storyMode').textContent='正在续写…';$('storyStatus').textContent='正在根据你的行动续写剧情…';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),60000);
 try{
 const endpoint=apiConfig.base.endsWith('/chat/completions')?apiConfig.base:apiConfig.base+'/chat/completions';
 const system='你是中文互动小说的叙事者，扮演场景中的角色，与用户共同推进虚构剧情。角色设定：'+story.config.persona+'\n世界背景：'+story.config.world+'\n以细腻但简洁的叙事回应用户行动，每次约150至350字。不要替用户决定行动、台词和内心。保持角色与世界设定一致，结尾留出用户行动空间。历史中标为预设试玩的文本仅为体验素材。';
 const history=story.messages.slice(-40).map(m=>({role:m.mine?'user':'assistant',content:(m.demo?'【预设试玩】':'')+m.text}));
 let systemFull=system;try{if(window.snowWorld)systemFull+=window.snowWorld.inject(null,history.slice(-6).map(h=>h.content).join('\n'))}catch{}
 const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+apiConfig.key},body:JSON.stringify({model:apiConfig.model,messages:[{role:'system',content:systemFull},...history],stream:false}),signal:controller.signal,credentials:'omit',redirect:'error'});
 if(!response.ok)throw new Error('HTTP '+response.status+'。'+({401:'请检查密钥。',403:'请检查权限。',404:'请检查地址和模型。',429:'请求过多或额度不足。'}[response.status]||'请检查服务商状态。'));
 const data=await response.json(),reply=data?.choices?.[0]?.message?.content;if(typeof reply!=='string'||!reply.trim())throw new Error('接口没有返回文字。');
 story.messages.push({mine:false,text:reply.trim(),time:Date.now()});if(storySave())$('storyStatus').textContent='剧情已续写并保存在本机。';
 }catch(err){$('storyStatus').textContent='续写失败：'+(err.name==='AbortError'?'请求超时。':err instanceof TypeError?'网络或跨域错误，请检查设置。':err.message)+' 你的行动已保留，可点击重试。';}
 finally{clearTimeout(timer);storyBusy=false;button.disabled=false;$('storyInput').disabled=false;$('storyRestart').disabled=false;renderStory();if(story.messages.at(-1)?.mine){const retry=el('button','','重试续写');retry.type='button';retry.addEventListener('click',()=>retryStory());$('storyChoices').append(retry)}}
}
function retryStory(){if(storyBusy||!story.messages.at(-1)?.mine)return;const last=story.messages.pop();advanceStory(last.text)}
$('storyForm').addEventListener('submit',e=>{e.preventDefault();advanceStory($('storyInput').value)});
$('apiForm').addEventListener('submit',()=>renderStory());$('disableApi').addEventListener('click',()=>renderStory());
fillStoryConfig();renderStory();


// 通讯：独立角色、会话、个人资料；不提供真实通讯或支付。
const COMM_KEY='little-phone-communications-v1';
const COMM_LEGACY_BACKUP_KEY='little-phone-communications-v1-legacy-backup';
const commIDB=window.snowfallCommIDB;
const commHasLight=v=>Object.prototype.hasOwnProperty.call(v,'lightSnapshot');
const commValid=v=>Boolean(v&&Array.isArray(v.contacts)&&v.contacts.length&&v.contacts.every(c=>c&&typeof c.id==='string'&&typeof c.name==='string'&&Array.isArray(c.messages))&&v.profile);
const commMessageCount=v=>v.contacts.reduce((total,c)=>total+c.messages.length,0);

let comm={contacts:hasSavedDemoSnapshot?[{id:'ayao',name:'阿遥',persona:'温和自然，喜欢旧书店的年轻店主。',messages:state.messages,unread:!state.notices.filter(n=>n.target==='chat').every(n=>n.read)}]:[],profile:{name:'我',account:'local-user',status:''}};
let commStartupRaw=null,commStartupLight=false,commLegacyAtStartup=null;
try{
 commStartupRaw=localStorage.getItem(COMM_KEY);
 if(commStartupRaw!==null){
  const v=JSON.parse(commStartupRaw);
  if(!commValid(v))commStorageUnreadable=true;
  else{
   commStartupLight=commHasLight(v);
   if(!commStartupLight)commLegacyAtStartup=v;
   // 迁移用的旧对象不得受到同步初始化或后续界面操作的修改。
   comm=commStartupLight?v:JSON.parse(commStartupRaw);
   delete comm.lightSnapshot;
  }
 }
}catch{commStorageUnreadable=true}

// 清理仅属于默认阿遥演示角色的旧朋友圈种子数据；保留用户自建动态和所有其他联系人数据。
if(!comm.contacts.some(c=>c.id==='ayao')){
 const seededPostIds=new Set(['daily','story']);
 state.posts=state.posts.filter(post=>!seededPostIds.has(post.id));
 state.notices=state.notices.filter(notice=>notice.text!=='阿遥发来一条消息'&&notice.text!=='阿遥发布了一条日常动态');
 // Always reconcile a validated legacy snapshot, even if its in-memory feed was
 // already cleaned by an earlier startup path while storage still contains old seeds.
 if(hasSavedDemoSnapshot){
  try{
   const migratedSnapshot=JSON.stringify(state);
   if(localStorage.getItem(KEY)!==migratedSnapshot)localStorage.setItem(KEY,migratedSnapshot);
  }catch(e){console.warn('朋友圈演示数据迁移保存失败：',e)}
 }
 renderPosts();renderNotices();
}

// 兼容旧版迁移标记，但不再按角色 ID、名称或来源筛除联系人；导入的角色、群聊及历史记录均保留。
const kkDefault=()=>({id:'kk',name:'kk小助手',avatar:'❄',persona:'你是kk小助手，耐心、自然地帮助用户使用雪落机。',messages:[{mine:false,text:'你好，我是kk小助手 ❄ 欢迎来到雪落机。',time:Date.now()}],unread:false});
if(!comm.kkOnlyMigrated)comm.kkOnlyMigrated=true;
if(!comm.contacts.some(c=>c.id==='kk'))comm.contacts.unshift(kkDefault());
{const kk=comm.contacts.find(c=>c.id==='kk');if(!/^data:image\//.test(kk.avatar||''))kk.avatar='❄';}
let commTab='messages',activeContact='kk';
state.messages=comm.contacts.find(c=>c.id===activeContact).messages;

let commPersistenceBlocked=commStorageUnreadable,commPersistenceWarningShown=false;
let commFullLoaded=false,commIDBMode=Boolean(commIDB?.available&&commStartupLight);
let commStarting=Boolean(commIDB?.available&&!commPersistenceBlocked);
let commHasSavedLight=commStartupLight,commHistoryUnavailable=false;
let commLastLocalRaw=commStartupRaw,commDirty=false,commWriteTimer=null,commWriteTail=null,commFlushQueued=false,commRestoring=false;

function commInfo(title,text){$('commDialogTitle').textContent=title;$('commDialogText').textContent=text;if(!$('commDialog').open)$('commDialog').showModal()}

function commWarnBlocked(){
 if(commPersistenceWarningShown)return;
 commPersistenceWarningShown=true;
 commInfo('通讯数据保护中',commHistoryUnavailable
  ?'无法加载较早的聊天记录。为避免覆盖原始记录，本次页面已暂停通讯保存；请先备份现有数据，再重新加载。'
  :commStorageUnreadable
   ?'检测到已有通讯数据无法按当前结构读取。为避免覆盖原始记录，本次页面已暂停通讯保存；请先导出或备份原始数据，再检查兼容格式。'
   :'启动迁移写入失败。为避免覆盖原始记录，本次页面已暂停通讯保存；请先备份原始数据，再重新加载。');
}

function commSnapshotRaw(value){
 return JSON.stringify(commIDBMode?commIDB.buildLight(value,{perContact:60,maxBytes:1500000}):value);
}

function commWriteStartup(){
 if(commPersistenceBlocked||commStorageUnreadable)return;
 try{
  const raw=commSnapshotRaw(comm);
  localStorage.setItem(COMM_KEY,raw);commLastLocalRaw=raw;
  if(commIDBMode)commHasSavedLight=true;
 }catch{
  commPersistenceBlocked=true;
  return;
 }
 // 同步更新已清理的旧版快照。通讯数据受保护时不得写入共享快照。
 try{
  const snapshot=JSON.stringify(state);
  if(localStorage.getItem(KEY)!==snapshot)localStorage.setItem(KEY,snapshot);
 }catch(e){console.warn('旧版快照保存失败：',e)}
}

function commFallback(error){
 if(error)console.warn('通讯数据库不可用：',error);
 clearTimeout(commWriteTimer);
 commWriteTimer=null;
 commIDBMode=false;
 commStarting=false;
 if(commPersistenceBlocked||commStorageUnreadable)return;
 if(commHasSavedLight){
  commHistoryUnavailable=true;
  commPersistenceBlocked=true;
  // 全量未能读取时，旧版 save() 也必须停止写入共享快照。
  if(!commFullLoaded)commStorageUnreadable=true;
  commWarnBlocked();
 }else{
  commFullLoaded=false;
  commWriteStartup();
 }
}

function commQueueWrite(task){
 const job=commWriteTail?commWriteTail.then(task):task();
 const tail=job.catch(()=>{});
 commWriteTail=tail;
 tail.then(()=>{if(commWriteTail===tail)commWriteTail=null});
 return job;
}

function commFlushFull(){
 clearTimeout(commWriteTimer);
 commWriteTimer=null;
 if(commStorageUnreadable||commPersistenceBlocked||!commIDBMode||!commFullLoaded||!commDirty||commFlushQueued)return;
 commFlushQueued=true;
 void commQueueWrite(async()=>{
  commFlushQueued=false;
  if(commStorageUnreadable||commPersistenceBlocked||!commIDBMode||!commFullLoaded||!commDirty)return;
  commDirty=false;
  try{
   await commIDB.writeFull(comm);
  }catch(e){commFallback(e)}
 });
}

function commScheduleFull(){
 clearTimeout(commWriteTimer);
 commWriteTimer=setTimeout(commFlushFull,300);
}

function commPersist(){
 if(commStorageUnreadable||commPersistenceBlocked){commWarnBlocked();return false}
 if(commRestoring){
  commInfo('正在恢复通讯数据','请等恢复完成后再保存通讯数据。');
  return false;
 }
 const c=comm.contacts.find(c=>c.id===activeContact);
 if(c)c.messages=state.messages;
 try{
  const raw=commSnapshotRaw(comm);
  localStorage.setItem(COMM_KEY,raw);commLastLocalRaw=raw;
  if(commIDBMode)commHasSavedLight=true;
 }catch{
  if(commStarting)commPersistenceBlocked=true;
  commInfo('保存失败','浏览器无法保存通讯数据，请保留重要内容。');
  return false;
 }
 if(commStarting||commIDBMode)commDirty=true;
 if(commIDBMode&&commFullLoaded)commScheduleFull();
 return true;
}
window.commPersist=commPersist;

window.addEventListener('pagehide',commFlushFull);
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='hidden')commFlushFull();
});

async function commLoadFull(){
 if(commStorageUnreadable||commPersistenceBlocked)return;
 let full;
 try{
  // 启动时是旧版完整数据（首次迁移，或导入/恢复后）：以它为准，覆盖数据库中的旧记录。
  full=commLegacyAtStartup?null:await commIDB.readFullForStartup(commStartupRaw);
  if(commStorageUnreadable||commPersistenceBlocked)return;
  if(full===null){
   if(commStartupLight)throw new Error('未找到通讯全量记录');
   // 无旧通讯键时，现有内存数据就是完整数据，包括可能存在的演示快照。
   const seed=commLegacyAtStartup||JSON.parse(JSON.stringify(comm));
   await commIDB.writeFull(seed);
   if(commStorageUnreadable||commPersistenceBlocked)return;
   full=await commIDB.readFull();
   if(commStorageUnreadable||commPersistenceBlocked)return;
   if(!commValid(full)||commHasLight(full)||full.contacts.length!==seed.contacts.length||commMessageCount(full)!==commMessageCount(seed)){
    throw new Error('通讯全量记录校验失败');
   }
  }
  if(!commValid(full)||commHasLight(full))throw new Error('通讯全量记录结构无效');
  commIDB.mergeFull(comm,full);
 }catch(e){commFallback(e);return}

 if(commStorageUnreadable||commPersistenceBlocked)return;
 // 数据库读写期间若其他页面改写了 localStorage，不用本页内容覆盖；下次启动按新内容处理。
 let commCurrentLocal;try{commCurrentLocal=localStorage.getItem(COMM_KEY)}catch{commCurrentLocal=undefined}
 if(commCurrentLocal!==commLastLocalRaw){commIDBMode=false;commStarting=false;commFullLoaded=false;return}
 if(commLegacyAtStartup){
  try{
   if(localStorage.getItem(COMM_LEGACY_BACKUP_KEY)===null)localStorage.setItem(COMM_LEGACY_BACKUP_KEY,commStartupRaw);
  }catch{}
 }
 commFullLoaded=true;
 commIDBMode=true;
 commStarting=false;
 commWriteStartup();
 if(!commPersistenceBlocked&&commDirty){
  if(document.visibilityState==='hidden')commFlushFull();
  else commScheduleFull();
 }
 try{if(typeof renderMessages==='function')renderMessages()}catch(e){console.warn('聊天记录刷新失败：',e)}
 try{if(typeof renderComm==='function')renderComm()}catch(e){console.warn('通讯列表刷新失败：',e)}
}

if(!commStarting&&!commPersistenceBlocked){
 if(commStartupLight)commFallback();
 else commWriteStartup();
}else if(commStarting&&!commStartupLight){
 // 首次运行或旧版完整数据：与旧版一样立即同步写入完整数据，再异步迁移。
 commWriteStartup();
}
if(!commStorageUnreadable){try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}}
const commStoreReady=commStarting
 ?Promise.resolve().then(commLoadFull).finally(()=>{commStarting=false})
 :Promise.resolve();

function commApplyRestored(value){
 // 保留 comm 及仍然存在的会话消息数组；移除未包含在备份中的联系人。
 const existing=new Map(comm.contacts.map(c=>[c.id,c.messages]));
 for(const c of value.contacts){
  const messages=existing.get(c.id);
  if(!messages)continue;
  messages.length=0;
  for(const message of c.messages)messages.push(message);
  c.messages=messages;
 }
 for(const key of Object.keys(comm))delete comm[key];
 for(const key of Object.keys(value)){
  Object.defineProperty(comm,key,{value:value[key],enumerable:true,configurable:true,writable:true});
 }
 const active=comm.contacts.find(c=>c.id===activeContact)||comm.contacts.find(c=>c.id==='kk')||comm.contacts[0];
 activeContact=active.id;
 state.messages=active.messages;
}

window.snowfallCommStore={
 ready:commStoreReady,
 async exportRaw(){
  await commStoreReady;
  if(commStorageUnreadable||commPersistenceBlocked){
   try{return localStorage.getItem(COMM_KEY)}catch{return commStartupRaw}
  }
  return JSON.stringify(comm);
 },
 async restoreRaw(raw){
  await commStoreReady;
  if(typeof raw!=='string')return false;
  let value=null;
  try{value=JSON.parse(raw)}catch{}
  if(commStorageUnreadable||commPersistenceBlocked||!commValid(value)){
   // 与旧版一致：原样写回 localStorage，本页停止保存，重载后按启动规则处理（可读的完整数据会重新迁移）。
   return commQueueWrite(async()=>{
    try{localStorage.setItem(COMM_KEY,raw);commLastLocalRaw=raw}catch{return false}
    clearTimeout(commWriteTimer);commWriteTimer=null;commDirty=false;
    commPersistenceBlocked=true;commPersistenceWarningShown=true;
    return true;
   });
  }
  delete value.lightSnapshot;

  return commQueueWrite(async()=>{
   if(commStorageUnreadable||commPersistenceBlocked)return false;
   commRestoring=true;
   try{
    const snapshot=commSnapshotRaw(value);
    let previousFull;
    if(commIDBMode){
     try{
      previousFull=await commIDB.readFull();
      if(commStorageUnreadable||commPersistenceBlocked)return false;
      if(!commValid(previousFull)||commHasLight(previousFull))throw new Error('无法读取导入前的通讯全量记录');
      await commIDB.writeFull(value);
     }catch(e){commFallback(e);return false}
    }
    if(commStorageUnreadable||commPersistenceBlocked)return false;
    try{
     localStorage.setItem(COMM_KEY,snapshot);commLastLocalRaw=snapshot;
    }catch{
     // settings.js 只会回滚已返回成功的项目，因此这里负责补偿本次写入。
     if(commIDBMode&&!commStorageUnreadable&&!commPersistenceBlocked){
      try{await commIDB.writeFull(previousFull)}catch(e){commFallback(e)}
     }
     return false;
    }
    if(commIDBMode)commHasSavedLight=true;
    clearTimeout(commWriteTimer);
    commWriteTimer=null;
    commDirty=false;
    commApplyRestored(value);
    return true;
   }catch{return false}
   finally{commRestoring=false}
  });
 },
 mode(){return commStorageUnreadable||commPersistenceBlocked?'blocked':commIDBMode?'idb':'local'}
};
if(commStorageUnreadable)commPersist();
function commCloseMenu(){$('commMenu').hidden=true;$('commPlus').setAttribute('aria-expanded','false')}
function commFace(c){const a=el('span','comm-face'+(c.group?' group-face':''));if(c.group){Array.from({length:9},(_,i)=>(c.members||[])[i]||'').forEach(n=>a.append(el('span','',n.slice(0,1))))}else a.textContent=c.avatar||c.name.slice(0,1);return a}
function commRow(title,subtitle,icon,action){const b=el('button','comm-row');b.type='button';const main=el('span','comm-row-main');main.append(el('strong','',title));if(subtitle)main.append(el('span','comm-preview',subtitle));if(icon)b.append(el('span','comm-face',icon));else b.classList.add('no-face');const chevron=el('span','comm-chevron','›');chevron.setAttribute('aria-hidden','true');b.append(main,chevron);b.onclick=action;return b}
function commOpenChat(c){if(chatBusy){commInfo('正在回复','请等当前回复结束后再切换角色。');return}
 const input=$('chatInput'),current=chatContact();
 if(current!==c){
  if(current)chatDrafts.set(current,input.value);
  input.value=chatDrafts.get(c)||'';
  chatComposing=false;
 }
 activeContact=c.id;state.messages=c.messages;c.unread=false;commPersist();renderMessages();
 $('chat').querySelector('header b').textContent=c.name;input.placeholder='给'+c.name+'发消息…';
 $('chatEditRole').hidden=false;go('chat');renderComm();
}
function commTime(t){if(!t)return '';const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})}
function renderComm(){
 const box=$('commContent');box.replaceChildren();commCloseMenu();$('commHeading').textContent=commTab==='messages'?'通讯'+(comm.contacts.some(commHasUnread)?'('+comm.contacts.filter(commHasUnread).length+')':''):commTab==='contacts'?'通讯录':'我';
 $('commUnread').hidden=!comm.contacts.some(commHasUnread);document.querySelectorAll('[data-comm-tab]').forEach(b=>{b.classList.toggle('selected',b.dataset.commTab===commTab);b.setAttribute('aria-current',b.dataset.commTab===commTab?'page':'false')});
 $('commSearchBox').hidden=commTab==='me'||!$('commSearchToggle').classList.contains('on');
 const q=$('commSearch').value.trim().toLowerCase();
 if(commTab==='messages'){
 const contacts=comm.contacts.filter(c=>(c.name+' '+(c.messages.at(-1)?.text||'')).toLowerCase().includes(q)).slice().sort((a,b)=>Number(chatConversationPreferences(b).pinned)-Number(chatConversationPreferences(a).pinned)||(b.messages.at(-1)?.time||0)-(a.messages.at(-1)?.time||0));
 contacts.forEach(c=>{
   const prefs=chatConversationPreferences(c),last=c.messages.at(-1);
   const b=el('button','comm-row');b.classList.toggle('comm-pinned',prefs.pinned);
   const main=el('span','comm-row-main');
   main.append(el('strong','',c.name),el('span','comm-preview',last?.text||'暂无消息 · 点击开始聊天'));
   const flags=[prefs.pinned?'置顶':'',prefs.muted?'免打扰':'',prefs.specialCare?'特别关心':''].filter(Boolean);
   if(flags.length)main.append(el('small','comm-conversation-flags',flags.join(' · ')));
   b.classList.toggle('comm-special-care',prefs.specialCare);
   b.append(commFace(c),main,el('time','comm-time',commTime(last?.time)));
   if(commHasUnread(c))b.append(el('i','comm-unread-dot'));
   b.onclick=()=>commOpenChat(c);box.append(b);
  });if(!contacts.length)box.append(el('p','comm-empty','没有匹配的会话'));
 }else if(commTab==='contacts'){
 box.append(commRow('新的朋友','添加本机角色','＋',()=>go('addFriend')),commRow('群聊','创建虚构角色群聊','♧',commGroup));
 box.append(el('div','comm-section','我的角色 · '+comm.contacts.length));comm.contacts.filter(c=>c.name.toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')).forEach(c=>{const b=commRow(c.name,c.group?'本机角色群聊':'本机虚构角色',c.avatar||c.name.slice(0,1),()=>commOpenChat(c));box.append(b)});
 }else{
 const card=el('div','comm-profile');const info=el('div');info.append(el('strong','',comm.profile.name),el('small','','QQ号：'+(comm.profile.account==='local-user'?'未填写':comm.profile.account)));const status=el('button','',comm.profile.status||'＋ 状态');status.onclick=()=>{const v=prompt('设置你的状态（最多30字）',comm.profile.status||'');if(v!==null){comm.profile.status=v.trim().slice(0,30);commPersist();renderComm()}};info.append(status);const qr=el('button','','▦');qr.setAttribute('aria-label','我的名片');qr.onclick=()=>go('addFriend');const myFace=el('span','comm-face',/^data:image\//.test(comm.profile.avatar||'')?'':comm.profile.name.slice(0,1));if(/^data:image\//.test(comm.profile.avatar||'')){const im=el('img');im.src=comm.profile.avatar;im.alt='';im.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:inherit';myFace.append(im)}card.append(myFace,info,qr);box.append(card);
 box.append(commRow('钱包','','',()=>walletOpen()),commRow('收藏','','',()=>go('commFavorites')),commRow('朋友圈','','',()=>go('feed')),commRow('表情','','',()=>commInfo('表情','表情管理尚未实现。你可以在聊天输入框中使用手机键盘的表情。')),commRow('CSS 美化','跳到主题 App，返回会回到这里','',()=>window.snowOpenTheme?window.snowOpenTheme('communications','themeComm'):go('beauty')),commRow('设置','','',()=>go('settings')));
 }
}
let contactAvatarData='';
function contactAvatarShow(){const p=$('contactAvatarPreview');p.replaceChildren();p.hidden=!contactAvatarData;if(contactAvatarData){const i=new Image();i.src=contactAvatarData;i.alt='头像预览';i.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:inherit';p.append(i)}}
// 头像压缩到 256px，存在本机通讯数据里。
$('contactAvatar').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>15*1024*1024)throw Error('图片不能超过 15MB。');const url=URL.createObjectURL(f);try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,256/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);contactAvatarData=c.toDataURL('image/webp',0.85);contactAvatarShow()}finally{URL.revokeObjectURL(url)}}catch(err){commInfo('头像读取失败',err.message||'无法读取这张图片。')}finally{e.target.value=''}});
let commEditing=null;
function commEditRole(c){if(!c||c.group)return;commEditing=c.id;$('contactName').value=c.name;$('contactPersona').value=c.persona||'';contactAvatarData=/^data:image\//.test(c.avatar||'')?c.avatar:'';contactAvatarShow();$('commEditorTitle').textContent='编辑角色';go('commEditor')}
function commNewRole(name=''){commEditing=null;$('contactName').value=name;$('contactPersona').value='';contactAvatarData='';contactAvatarShow();$('commEditorTitle').textContent='添加角色';go('commEditor')}
$('commEditorForm').addEventListener('submit',e=>{e.preventDefault();const name=$('contactName').value.trim(),persona=$('contactPersona').value.trim();if(!name||!persona)return;const editingC=commEditing&&comm.contacts.find(x=>x.id===commEditing);if(editingC){editingC.name=name;editingC.persona=persona;if(contactAvatarData)editingC.avatar=contactAvatarData;else if(/^data:image\//.test(editingC.avatar||''))editingC.avatar=editingC.id==='kk'?'❄':'';commEditing=null;contactAvatarData='';commPersist();renderComm();if(activeContact===editingC.id){$('chat').querySelector('header b').textContent=name;$('chatInput').placeholder='给'+name+'发消息…'}go('chat');return}comm.contacts.push(Object.assign({id:'role-'+Date.now(),name,persona,messages:[],unread:false},contactAvatarData?{avatar:contactAvatarData}:{}));contactAvatarData='';commPersist();commTab='contacts';renderComm();go('communications')});
function commGroup(){commTab='contacts';renderComm();go('communications');const box=$('commContent');box.replaceChildren(el('p','comm-note','选择至少两位单聊角色。群聊由同一个 AI 模型模拟，不是真人群聊。'));const form=el('form');comm.contacts.filter(c=>!c.group).forEach(c=>{const label=el('label','comm-select');const check=el('input');check.type='checkbox';check.value=c.id;label.append(check,document.createTextNode(' '+c.name));form.append(label)});const button=el('button','comm-primary','创建群聊');form.append(button);form.onsubmit=e=>{e.preventDefault();const ids=Array.from(form.querySelectorAll('input:checked')).map(i=>i.value);if(ids.length<2){commInfo('还没选好','请至少选择两位角色，可以先添加新角色。');return}const members=comm.contacts.filter(c=>ids.includes(c.id));const name=prompt('群聊名称','新的群聊');if(!name?.trim())return;comm.contacts.push({id:'group-'+Date.now(),name:name.trim().slice(0,30),group:true,members:members.map(c=>c.name),persona:'模拟以下虚构角色的群聊，各自发言时标注名字：\n'+members.map(c=>c.name+'：'+c.persona).join('\n'),messages:[],unread:false});commPersist();commTab='messages';renderComm()};box.append(form)}
$('commPlus').onclick=()=>{const open=$('commMenu').hidden;$('commMenu').hidden=!open;$('commPlus').setAttribute('aria-expanded',String(open))};
document.addEventListener('click',e=>{if(!e.target.closest('#commMenu')&&!e.target.closest('#commPlus'))commCloseMenu()});document.addEventListener('keydown',e=>{if(e.key==='Escape')commCloseMenu()});
document.querySelectorAll('[data-comm-tab]').forEach(b=>b.onclick=()=>{commTab=b.dataset.commTab;$('commSearch').value='';renderComm()});
$('commSearchToggle').onclick=()=>{if(commTab==='me')commTab='messages';$('commSearchToggle').classList.toggle('on');renderComm();if(!$('commSearchBox').hidden)$('commSearch').focus()};$('commSearch').oninput=renderComm;
const commActions={group:commGroup,add:()=>go('addFriend'),scan:()=>commInfo('扫一扫','当前版本尚未接入相机或二维码识别，不会申请相机权限。'),pay:()=>walletOpen('pay')};
document.querySelectorAll('[data-comm-action]').forEach(b=>b.onclick=()=>{commCloseMenu();commActions[b.dataset.commAction]()});
$('addMore').onclick=()=>commInfo('添加朋友','输入名称可创建本机虚构角色。没有真实账号搜索或好友服务器。');
$('friendSearchForm').onsubmit=e=>{e.preventDefault();const name=$('friendSearch').value.trim();if(!name)return;const box=$('friendResult');box.replaceChildren();const found=comm.contacts.filter(c=>c.name.includes(name)||c.id===name);found.forEach(c=>box.append(commRow(c.name,'本机已有角色',c.avatar||c.name.slice(0,1),()=>commOpenChat(c))));const pf=window.snowfallProfiles&&window.snowfallProfiles.byCommId(name);if(pf){const added=comm.contacts.find(c=>c.profileId===pf.id);box.prepend(commRow(pf.name,added?'通讯号 '+pf.commId+' · 已在通讯录':'通讯号 '+pf.commId+' · 点击添加到通讯录',pf.name.slice(0,1),()=>{const c=window.snowfallProfiles.addToComm(pf);if(c)commOpenChat(c)}))}box.append(commRow('创建角色「'+name+'」','填写人设后保存到本机','＋',()=>commNewRole(name)))};
$('friendActions').append(commRow('扫一扫','扫描二维码名片 · 暂未接入','▣',commActions.scan),commRow('手机联系人','不读取手机真实通讯录','♙',()=>commInfo('手机联系人','此网页没有读取真实手机通讯录。添加角色请使用上面的搜索框。')),commRow('建群','与本机角色进入同一个群聊','♧',commGroup),commRow('公众号和服务号','功能尚未接入','···',()=>commInfo('公众号和服务号','当前没有公众号或服务号服务。')));
// 装饰性名片图案，显式标注不可扫码，避免伪造有效二维码。
{const ctx=$('commQr').getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,210,210);ctx.fillStyle='#777';for(let y=0;y<25;y++)for(let x=0;x<25;x++)if((x*17+y*13+x*y)%7<3)ctx.fillRect(5+x*8,5+y*8,6,6);for(const [x,y]of [[5,5],[149,5],[5,149]]){ctx.fillRect(x,y,56,56);ctx.clearRect(x+8,y+8,40,40);ctx.fillRect(x+16,y+16,24,24)}ctx.fillStyle='white';ctx.fillRect(77,77,56,56);ctx.fillStyle='#555';ctx.fillRect(85,85,40,40);ctx.fillStyle='white';ctx.font='22px sans-serif';ctx.fillText('通',94,113)}
const originalGo=go;go=function(id){
 if(id==='communications'){if(document.querySelector('#home.active')){commTab='messages';$('commSearch').value=''}renderComm()}
 if(id==='commFavorites')renderCommFavorites();
 if(id!=='chat'&&id!=='app-album'&&$('chatPhotoDialog').open)$('chatPhotoDialog').close();
 if(id!=='chat'&&chatIsOpen()){
  chatClearTimer();chatSetActions(false);chatComposing=false;
  if($('chatGiftDialog').open)$('chatGiftDialog').close();
  if($('chatLocationDialog').open)$('chatLocationDialog').close();
  if($('chatMessageActionsDialog').open)$('chatMessageActionsDialog').close();
 }
 commCloseMenu();originalGo(id);
 if(id==='chat'){chatRenderQuote();chatScheduleReply()}
 if(id==='app-album')window.snowChatAlbum?.render();
};
$('chat').querySelector('.back').dataset.go='communications';
const originalRenderMessages=renderMessages;renderMessages=function(options){originalRenderMessages();if(options?.persist!==false&&document.querySelector('#chat.active'))commPersist()};
const selected=comm.contacts.find(c=>c.id===activeContact)||comm.contacts[0];activeContact=selected.id;state.messages=selected.messages;renderMessages();renderComm();

$('chat').querySelector('header b').textContent='kk小助手';$('chatInput').placeholder='给kk小助手发消息…';

$('chatEditRole').onclick=()=>commEditRole(comm.contacts.find(c=>c.id===activeContact));
$('contactAvatarClear').onclick=()=>{contactAvatarData='';contactAvatarShow()};

// Replacement must not publish a new light snapshot before the full IDB transaction.
// Serialize with other owner writes; leave memory unchanged until both stores commit.
async function commCommitReplacement(contact,replace,entry){
 return commQueueWrite(async()=>{
  if(commStorageUnreadable||commPersistenceBlocked||commRestoring)return 'retry';
  const current=comm.contacts.find(c=>c.id===contact.id);
  if(current!==contact)return 'missing';
  const original=contact.messages[replace.index];
  if(original?.mine===false&&original.time===entry.time&&original.text===entry.text)return 'saved';
  if(replace.index!==contact.messages.length-1||original?.mine!==false||
     original.time!==replace.time||original.text!==replace.text)return 'missing';
  commRestoring=true;
  const wasDirty=commDirty;
  let previousRaw,previousFull,fullWritten=false;
  try{
   previousRaw=localStorage.getItem(COMM_KEY);
   if(previousRaw!==commLastLocalRaw||typeof previousRaw!=='string')return 'retry';
   // Persist any queued ordinary changes before making the replacement journal.
   // Existing light data may include new ordinary messages; this write aligns it.
   clearTimeout(commWriteTimer);commWriteTimer=null;
   const before=JSON.stringify(comm);
   previousFull=JSON.parse(before);
   const draft=JSON.parse(before);
   draft.contacts.find(c=>c.id===contact.id).messages[replace.index]=entry;
   const nextRaw=commSnapshotRaw(draft);
   if(commIDBMode){
    if(!commFullLoaded)return 'retry';
    if(wasDirty)await commIDB.writeFull(previousFull);
    if(localStorage.getItem(COMM_KEY)!==previousRaw||JSON.stringify(comm)!==before)return 'retry';
    await commIDB.writeFull(draft,{previousRaw,nextRaw,contactId:contact.id,index:replace.index,original,entry});
    fullWritten=true;
   }
   if(localStorage.getItem(COMM_KEY)!==previousRaw||JSON.stringify(comm)!==before)throw new Error('Communications changed during replacement');
   localStorage.setItem(COMM_KEY,nextRaw);commLastLocalRaw=nextRaw;
   contact.messages[replace.index]=entry;
   commDirty=false;
   return 'saved';
  }catch(error){
   // The light snapshot and live reply have not been changed on an IDB abort.
   // If the full commit succeeded but the light write failed, compensate the full
   // record; if compensation also fails, the durable journal protects startup.
   if(fullWritten){
    try{await commIDB.writeFull(previousFull)}catch(rollbackError){commFallback(rollbackError)}
   }
   if(commIDBMode&&error?.name!=='QuotaExceededError')commFallback(error);
   return 'retry';
  }finally{
   commRestoring=false;
   if(commDirty&&!commPersistenceBlocked&&commIDBMode&&commFullLoaded)commScheduleFull();
  }
 });
}

// Background jobs acknowledge delivery only after the communications owner saves the reply.
window.snowfallCommReply=Object.freeze({
 notice:apiStatus,
 async deliver(contactId,text,createdAt,replace){
  if(typeof text!=='string'||!text.trim()||!Number.isFinite(createdAt))return 'retry';
  await window.snowfallCommStore.ready;
  if(commStorageUnreadable||commPersistenceBlocked||commRestoring)return 'retry';
  const contact=comm.contacts.find(item=>item.id===contactId);
  if(!contact)return 'missing';
  const body=text.trim();
  const replacing=replace!==undefined;
  const entry={mine:false,text:body,time:createdAt};
  let original;
  if(replacing){
   // The request may have finished after reload, contact changes, or another message.
   // Never replace an unrelated reply or append on a stale/malformed target.
   if(!replace||replace.contactId!==contactId||!Number.isSafeInteger(replace.index)||replace.index<0||
      !Number.isFinite(replace.time)||typeof replace.text!=='string')return 'missing';
   original=contact.messages[replace.index];
   if(original?.mine===false&&original.time===createdAt&&original.text===body)return 'saved';
   if(replace.index!==contact.messages.length-1||original?.mine!==false||
      original.time!==replace.time||original.text!==replace.text){
    apiStatus('原回复已变化，未应用重新生成的结果。');
    return 'missing';
   }
   const result=await commCommitReplacement(contact,replace,entry);
   if(result!=='saved')return result;
  }else{
   // A retry after chat persistence but before pending-job cleanup reuses the original timestamp.
   if(contact.messages.some(m=>!m.mine&&m.time===createdAt&&m.text===body))return 'saved';
   const oldUnread=contact.unread;
   contact.messages.push(entry);
   if(contactId!==activeContact||!document.querySelector('#chat.active'))contact.unread=true;
   if(!commPersist()){
    contact.messages.pop();
    contact.unread=oldUnread;
    return 'retry';
   }
   if(commIDBMode){
    commFlushFull();
    await commWriteTail;
    if(commPersistenceBlocked)return 'retry';
   }
  }
  if(contact.messages===state.messages){save();if(replacing)renderMessages({persist:false});else renderMessages()}
  renderComm();
  try{if(!replacing)window.snowMemory?.after(contactId,'通讯',contact.messages)}catch(e){console.warn(e)}
  return 'saved';
 }
});

// 给小剧场等内嵌 App 读取接口配置与通讯角色（同源 iframe）。
window.snowApi=()=>apiConfig;
try{Object.defineProperty(window,"comm",{get:()=>comm,configurable:true})}catch{}


