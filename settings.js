/* 雪落机 · 设置 App（按用户手绘稿）：
   设备（头像/姓名/QQ号） · API（文字/图像/语音） · 数据（备份导入与导出） · 其他（报错日志、MCP 工具）。
   文字 API 沿用 app.js 的 #apiForm 与 little-phone-api-v1，聊天、相遇照常使用。 */
(function(){
/* ---------- 报错日志：尽早开始记录 ---------- */
const LOG_KEY='snowfall-errorlog-v1';
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function validStored(k,v){
 if(k===LOG_KEY)return Array.isArray(v)&&v.every(x=>isRecord(x)&&Number.isFinite(x.t)&&typeof x.kind==='string'&&typeof x.text==='string');
 if(Object.values(CFG_KEY).includes(k))return isRecord(v)&&typeof v.base==='string'&&typeof v.key==='string'&&typeof v.model==='string'&&(v.provider===undefined||typeof v.provider==='string')&&(v.voice===undefined||typeof v.voice==='string');
 if(k===PRESET_KEY)return isRecord(v)&&Object.entries(v).every(([kind,list])=>['text','sub','image','voice'].includes(kind)&&Array.isArray(list)&&list.length<=20&&list.every(x=>isRecord(x)&&typeof x.name==='string'&&typeof x.base==='string'&&typeof x.model==='string'&&(x.key===undefined||typeof x.key==='string')));
 if(k===PROVIDER_KEY)return typeof v==='string';
 if(k===TIME_KEY)return isRecord(v)&&(v.aware===undefined||typeof v.aware==='boolean')&&(v.custom===undefined||typeof v.custom==='string')&&(v.flow===undefined||typeof v.flow==='boolean')&&(v.setAt===undefined||Number.isFinite(v.setAt));
 if(k===STATUS_KEY)return isRecord(v)&&(v.show===undefined||typeof v.show==='boolean');
 return true;
}
const storageIssues=new Set();
function storageReadable(k){
 try{const raw=localStorage.getItem(k);if(raw===null)return true;return validStored(k,JSON.parse(raw))}catch{return false}
}
function markStorageIssue(k){
 storageIssues.add(k);
 const node=document.getElementById('settingsStorageWarning');
 if(node){node.hidden=false;node.textContent='原始设置无法读取或结构不受支持，已暂停相关自动保存以保护旧数据。请先到「设置 → 备份导入与导出」导出备份，再修复或明确重置。'}
}
function resetStorage(k){
 try{localStorage.removeItem(k);storageIssues.delete(k);const node=document.getElementById('settingsStorageWarning');if(node&&!storageIssues.size){node.hidden=true;node.textContent=''}return true}catch{return false}
}
function readLog(){try{const raw=localStorage.getItem(LOG_KEY);if(raw===null)return[];const value=JSON.parse(raw);if(!validStored(LOG_KEY,value)){markStorageIssue(LOG_KEY);return[]}return value}catch{markStorageIssue(LOG_KEY);return[]}}
function addLog(kind,text){try{if(!storageReadable(LOG_KEY)){markStorageIssue(LOG_KEY);return}const list=readLog();list.push({t:Date.now(),kind,text:String(text).slice(0,800)});localStorage.setItem(LOG_KEY,JSON.stringify(list.slice(-200)))}catch{}}
window.snowLog=addLog;
window.addEventListener('error',e=>{if(e.message)addLog('错误',e.message+(e.filename?' @ '+e.filename.split('/').pop()+':'+e.lineno:''))});
window.addEventListener('unhandledrejection',e=>addLog('异步错误',e.reason&&e.reason.message||e.reason));
const cErr=console.error.bind(console);console.error=(...a)=>{addLog('控制台',a.map(x=>x&&x.message||String(x)).join(' '));cErr(...a)};
const cWarn=console.warn.bind(console);console.warn=(...a)=>{addLog('警告',a.map(x=>x&&x.message||String(x)).join(' '));cWarn(...a)};
const oAlert=window.alert.bind(window);window.alert=m=>{if(/失败|错误|无法|超时/.test(String(m)))addLog('提示',m);return oAlert(m)};

/* ---------- 供应商 ---------- */
const PROVIDERS={
 text:[['OpenAI','https://api.openai.com/v1'],['DeepSeek','https://api.deepseek.com/v1'],['硅基流动','https://api.siliconflow.cn/v1'],['阿里云百炼','https://dashscope.aliyuncs.com/compatible-mode/v1'],['智谱 GLM','https://open.bigmodel.cn/api/paas/v4'],['月之暗面 Kimi','https://api.moonshot.cn/v1'],['Google Gemini','https://generativelanguage.googleapis.com/v1beta/openai'],['OpenRouter','https://openrouter.ai/api/v1'],['自定义','']],
 image:[['OpenAI','https://api.openai.com/v1'],['硅基流动','https://api.siliconflow.cn/v1'],['智谱 GLM','https://open.bigmodel.cn/api/paas/v4'],['自定义','']],
 voice:[['OpenAI','https://api.openai.com/v1'],['硅基流动','https://api.siliconflow.cn/v1'],['自定义','']]
};
PROVIDERS.sub=PROVIDERS.text;
const KIND_NAME={text:'文字 API',sub:'副文字 API',image:'图像 API',voice:'语音 API'};
const CFG_KEY={sub:'snowfall-sub-api-v1',image:'snowfall-image-api-v1',voice:'snowfall-voice-api-v1'};
const PRESET_KEY='snowfall-api-presets-v1',PROVIDER_KEY='snowfall-text-provider-v1';
const $=id=>document.getElementById(id);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const jget=(k,d)=>{try{const raw=localStorage.getItem(k);if(raw===null)return d;const v=JSON.parse(raw);if(!validStored(k,v)){markStorageIssue(k);return d}return v}catch{markStorageIssue(k);return d}};
const jset=(k,v)=>{if(!storageReadable(k)){markStorageIssue(k);alert('原始设置无法读取，已暂停保存以保护旧数据。请先导出备份，再修复或明确重置。');return false}if(!validStored(k,v)){alert('设置数据结构不受支持，本次未保存。');return false}try{localStorage.setItem(k,JSON.stringify(v));return true}catch{alert('保存失败：浏览器存储空间不足。');return false}};

/* ---------- 时间敏感 / 状态栏 / 副文字 API（全局可用） ---------- */
const TIME_KEY='snowfall-time-v1',STATUS_KEY='snowfall-statusbar-v1';
function timeCfg(){const t=jget(TIME_KEY,{});return {aware:t.aware!==false,custom:typeof t.custom==='string'?t.custom:'',flow:t.flow!==false,setAt:+t.setAt||Date.now()}}
window.snowTime={
 aware:()=>timeCfg().aware,
 now(){const t=timeCfg();if(t.aware||!t.custom)return new Date();const base=new Date(t.custom).getTime();if(isNaN(base))return new Date();return new Date(base+(t.flow?Date.now()-t.setAt:0))}
};
function statusShown(){return jget(STATUS_KEY,{show:true}).show!==false}
// Read-only owner contract for the theme preview; no mutable state escapes.
window.snowStatusBar=Object.freeze({isShown:statusShown});
function applyStatus(){document.documentElement.classList.toggle('no-statusbar',!statusShown())}
applyStatus();
// 副文字 API：填了就用它，没填就用主文字 API
window.snowSubApi=()=>{const c=jget(CFG_KEY.sub,null);if(c&&c.base&&c.key&&c.model)return {enabled:true,base:c.base,key:c.key,model:c.model,sub:true};return window.snowApi?window.snowApi():jget('little-phone-api-v1',{})};
const clean=u=>u.trim().replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
function checkUrl(u){const url=new URL(u);if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))throw new Error('请用 https:// 开头的地址。');return u}
async function req(base,key,path,opt={},ms=30000){
 const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
 try{const r=await fetch(clean(base)+path,{...opt,headers:{'Authorization':'Bearer '+key,...(opt.body?{'Content-Type':'application/json'}:{})},signal:c.signal,credentials:'omit'});
  if(!r.ok){let m='';try{const j=await r.json();m=j.error&&(j.error.message||j.error)||j.message||''}catch{}throw new Error('HTTP '+r.status+({401:' 密钥不对或已过期',403:' 没有权限',404:' 地址或模型不对',429:' 请求太多或额度不足'}[r.status]||'')+(m?'：'+String(m).slice(0,120):''))}
  return await r.json()}
 catch(e){throw new Error(e.name==='AbortError'?'超时，没有回应。':e instanceof TypeError?'连不上：地址不对、网络不通，或服务商不允许网页直连。':e.message)}
 finally{clearTimeout(t)}
}
async function listModels(base,key){const j=await req(base,key,'/models');const ids=(j.data||j.models||[]).map(m=>m.id||m.name).filter(Boolean).map(s=>s.replace(/^models\//,''));if(!ids.length)throw new Error('服务商没有返回模型列表，请手动填写。');return ids.sort()}

/* ---------- 页面骨架 ---------- */
const ICON={profile:'',text:'✎',image:'▣',voice:'♪',data:'⇅',log:'!',mcp:'⚙'};
function row(id,title,sub,icon){return `<button type="button" class="set-row" data-view="${id}"><span class="set-ico">${icon}</span><span class="set-txt"><b>${title}</b>${sub?`<small id="sub-${id}">${sub}</small>`:''}</span><i>›</i></button>`}
function apiForm(kind){return `<form class="api-form set-api" id="f-${kind}" novalidate>
<label>URL<input name="base" type="url" placeholder="https://.../v1" autocomplete="off"></label>
<label>供应商<select name="provider"></select></label>
<label>key<input name="key" type="password" autocomplete="off" placeholder="服务商给的密钥"></label>
<label>模型<span class="set-model"><input name="model" autocomplete="off" placeholder="填写或拉取"><button type="button" class="set-pull">拉取模型</button></span></label>
<div class="set-models" hidden></div>
${kind==='voice'?'<label>音色（可选）<input name="voice" autocomplete="off" placeholder="例如 alloy"></label>':''}
<button type="submit" class="set-save">保存</button>
<div class="set-two"><button type="button" class="secondary set-preset">设为预设</button><button type="button" class="secondary set-test">测试连接</button></div>
<div class="set-presets"></div>
<p class="hint set-status" role="status" aria-live="polite"></p>
${kind==='sub'?'<button type="button" class="secondary set-off">清除这个接口</button><p class="hint">副文字 API 默认用来整理记忆、把桌面总 CSS 分类。不填就用主文字 API。可以填一个便宜的小模型省钱。</p>':''}${kind!=='text'&&kind!=='sub'?'<button type="button" class="secondary set-off">清除这个接口</button><p class="hint">'+(kind==='image'?'图像 API 用于以后的生图功能，目前先保存配置。':'语音 API 用于以后的朗读功能，目前先保存配置。')+'</p>':''}
</form>`}

function build(){
 const screen=$('settings');if(!screen||screen.dataset.built)return;screen.dataset.built='1';
 const old=screen.querySelector('.settings-body');const header=screen.querySelector('header');
 const title=header.querySelector('b');
 const wrap=el('div','set-wrap');
 wrap.innerHTML=`
<section class="set-view scroll" data-v="main">
 <h3>设备</h3>
 <button type="button" class="set-card" data-view="profile"><span class="set-avatar" id="setAvatar"></span><span class="set-txt"><b id="setName"></b><small id="setQQ"></small></span><i>›</i></button>
 <h3>API</h3><div class="set-group">${row('text','文字 API','',`<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>`)}${row('sub','副文字 API','',`<svg viewBox="0 0 24 24"><path d="M5 7h10M5 12h14M5 17h8"/><path d="M17 15.5l2 2 3.5-4"/></svg>`)}${row('image','图像 API','',`<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M5 17l4.5-4 3 2.5L16 12l3.5 3.5"/></svg>`)}${row('voice','语音 API','',`<svg viewBox="0 0 24 24"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg>`)}</div>
 <h3>显示</h3><div class="set-group">${row('time','时间','',`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`)}${row('statusbar','顶部状态栏','',`<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M9 6h6"/></svg>`)}</div>
 <h3>数据</h3><div class="set-group">${row('data','备份导入与导出','',`<svg viewBox="0 0 24 24"><path d="M8 4v14M4.5 14.5L8 18l3.5-3.5M16 20V6M12.5 9.5L16 6l3.5 3.5"/></svg>`)}</div>
 <h3>其他</h3><div class="set-group">${row('log','报错日志','',`<svg viewBox="0 0 24 24"><path d="M12 3.5l9 16H3z"/><path d="M12 10v4M12 16.8v.2"/></svg>`)}${row('mcp','MCP 工具','让角色查天气、点瑞幸',`<svg viewBox="0 0 24 24"><path d="M9 4v4M15 4v4M7 8h10v3a5 5 0 01-10 0zM12 16v4"/></svg>`)}</div>
 <p class="hint set-ver">雪落机 1.0</p>
</section>
<section class="set-view scroll" data-v="profile" hidden>
 <form class="api-form" id="setProfileForm">
  <div class="set-avatar big" id="setAvatarBig"></div>
  <label>头像<input id="setAvatarFile" type="file" accept="image/*"></label>
  <button type="button" class="secondary" id="setAvatarClear">不用图片头像</button>
  <label>姓名<input id="setNameInput" maxlength="20" required></label>
  <label>QQ号<input id="setQQInput" maxlength="20" inputmode="numeric" placeholder="展示用，不会连接真实 QQ"></label>
  <button type="submit" class="set-save">保存</button>
  <p class="hint" id="setProfileStatus" role="status"></p>
 </form>
</section>
<section class="set-view scroll" data-v="text" hidden><div id="setTextHost"></div></section>
<section class="set-view scroll" data-v="sub" hidden>${apiForm('sub')}</section>
<section class="set-view scroll" data-v="time" hidden>
 <div class="api-form">
  <label class="set-switch-row"><span><b>时间敏感</b><small>打开：角色知道现在真实的几点、隔了多久没聊。关闭：用你自定义的时间。</small></span><input type="checkbox" id="setTimeAware"></label>
  <div id="setTimeCustom">
   <label>自定义时间<input type="datetime-local" id="setTimeValue"></label>
   <label class="remember"><input type="checkbox" id="setTimeFlow">从设定那一刻起让时间继续走</label>
  </div>
  <button type="button" class="set-save" id="setTimeSave">保存</button><button type="button" class="secondary" id="setTimeReset">恢复默认时间设置</button>
  <p class="hint" id="setTimeStatus" role="status"></p>
  <p class="hint">状态栏、桌面时钟和聊天里角色知道的时间都会跟着这里。</p>
 </div>
</section>
<section class="set-view scroll" data-v="statusbar" hidden>
 <div class="api-form">
  <label class="set-switch-row"><span><b>显示顶部状态栏</b><small>关闭后，屏幕最上面那一行时间和信号就会消失。</small></span><input type="checkbox" id="setStatusShow"></label><button type="button" class="secondary" id="setStatusReset">恢复默认状态栏设置</button>
  <p class="hint">状态栏的样子可以在「主题 → 桌面美化 → 分区 CSS → 状态栏」里改。</p>
 </div>
</section>
<section class="set-view scroll" data-v="image" hidden>${apiForm('image')}</section>
<section class="set-view scroll" data-v="voice" hidden>${apiForm('voice')}</section>
<section class="set-view scroll" data-v="data" hidden>
 <div class="api-form">
  <p class="hint">备份会把这台手机上雪落机的全部内容（角色、聊天、相遇、主题、小组件、钱包、音乐、MCP 设置等）存成一个文件。换手机、换网址前先导出。</p>
  <label class="remember"><input type="checkbox" id="setIncKeys">备份里包含 API Key / Token（文件请勿发给别人）</label>
  <button type="button" class="set-save" id="setExport">导出备份文件</button>
  <label>导入备份<input type="file" id="setImport" accept=".json,application/json"></label>
  <p class="hint" id="setDataStatus" role="status"></p>
  <div id="setOldReset"></div>
 </div>
</section>
<section class="set-view scroll" data-v="log" hidden>
 <div class="set-two"><button type="button" class="secondary" id="setLogCopy">复制全部</button><button type="button" class="secondary" id="setLogClear">清空日志</button></div>
 <p class="hint" id="setLogStatus"></p><div id="setLogList" class="set-log"></div>
</section>
<section class="set-view scroll" data-v="mcp" hidden><div id="setMcpHost"></div></section>`;
 old.after(wrap);old.hidden=true;old.classList.add('set-old');const storageWarning=el('p','hint');storageWarning.id='settingsStorageWarning';storageWarning.setAttribute('role','alert');storageWarning.hidden=true;wrap.querySelector('[data-v="main"]').prepend(storageWarning);
 // 文字 API：搬入原表单，加上供应商、拉取模型、预设、测试
 const form=$('apiForm');const host=$('setTextHost');host.append(form);
 const st=$('apiStatus');
 form.classList.add('set-api');
 form.querySelectorAll('label').forEach(l=>{const t=l.firstChild;if(t&&t.nodeType===3){if(t.textContent.includes('接口基础地址'))t.textContent='URL';if(t.textContent.includes('API Key'))t.textContent='key';if(t.textContent.includes('模型名称'))t.textContent='模型'}});
 const baseL=$('apiBase').closest('label');const pv=el('label','','供应商');const sel=el('select');sel.id='apiProvider';pv.append(sel);baseL.after(pv);
 const keyL=$('apiKey').closest('label'),modelL=$('apiModel').closest('label');keyL.after(modelL);
 const mWrap=el('span','set-model');$('apiModel').before(mWrap);mWrap.append($('apiModel'));const pull=el('button','set-pull','拉取模型');pull.type='button';mWrap.append(pull);
 const models=el('div','set-models');models.hidden=true;modelL.after(models);
 const submit=form.querySelector('button[type=submit]');submit.textContent='保存';submit.classList.add('set-save');
 const remember=form.querySelector('.remember');submit.before(remember);
 const off=$('disableApi');off.classList.add('secondary');off.textContent='关闭接口并忘记密钥';
 const two=el('div','set-two');const bp=el('button','secondary set-preset','设为预设'),bt=el('button','secondary set-test','测试连接');bp.type=bt.type='button';two.append(bp,bt);submit.after(two);
 const presets=el('div','set-presets');two.after(presets);two.after(st);presets.after(off);
 const hint=old.querySelector('.hint');if(hint){const h=el('p','hint','用 OpenAI 兼容接口，URL 填到 /v1。聊天和相遇都用这里的设置。消息会发给服务商，可能产生费用；服务商必须允许网页直连。');off.after(h)}
 // 旧的清除按钮放到数据页
 const reset=$('reset');if(reset){const rh=old.querySelector('#reset+.hint');$('setOldReset').append(el('h3','','清除'),reset);if(rh)$('setOldReset').append(rh)}
 // MCP
 const mcp=$('mcpBox');if(mcp){$('setMcpHost').append(mcp);const h2=mcp.querySelector('h2');if(h2)h2.remove()}

 /* 导航 */
 let view='main';
 const backBtn=header.querySelector('.back');
 function show(v){view=v;wrap.querySelectorAll('.set-view').forEach(s=>s.hidden=s.dataset.v!==v);title.textContent=v==='main'?'设置':v==='profile'?'个人资料':v==='data'?'备份导入与导出':v==='log'?'报错日志':v==='mcp'?'MCP 工具':v==='time'?'时间':v==='statusbar'?'顶部状态栏':KIND_NAME[v];
  if(v==='main')renderMain();if(v==='log')renderLog();if(v==='profile')fillProfile();if(v==='text')renderPresets('text');if(v==='time')fillTime();if(v==='statusbar'){$('setStatusShow').checked=statusShown();$('setStatusShow').disabled=!storageReadable(STATUS_KEY)}
  const sec=wrap.querySelector(`[data-v="${v}"]`);if(sec)sec.scrollTop=0}
 wrap.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)show(b.dataset.view)});
 backBtn.addEventListener('click',e=>{if(view!=='main'){e.preventDefault();e.stopImmediatePropagation();show('main')}},true);
 document.querySelectorAll('[data-go="settings"]').forEach(b=>b.addEventListener('click',()=>show('main')));

 /* 主页摘要 */
 function apiSummary(kind){if(kind==='sub'){const c=jget(CFG_KEY.sub,null);return c&&c.base&&c.key?((c.provider||'已保存')+' · '+(c.model||'')):'未填 · 用主文字 API'}if(kind==='text'){const c=jget('little-phone-api-v1',null);return c&&c.enabled?((jget(PROVIDER_KEY,'')||'已启用')+' · '+(c.model||'')):'未连接'}const c=jget(CFG_KEY[kind],null);return c&&c.base?((c.provider||'已保存')+(c.model?' · '+c.model:'')):'未设置'}
 function renderMain(){{const tb=wrap.querySelector('[data-view="time"] .set-txt');let s=tb.querySelector('small');if(!s){s=el('small');tb.append(s)}const t=timeCfg();s.textContent=t.aware?'时间敏感 · 真实时间':'自定义时间';const sb=wrap.querySelector('[data-view="statusbar"] .set-txt');let s2=sb.querySelector('small');if(!s2){s2=el('small');sb.append(s2)}s2.textContent=statusShown()?'显示':'已隐藏'}
 ['text','sub','image','voice'].forEach(k=>{const b=wrap.querySelector(`[data-view="${k}"] .set-txt`);let s=b.querySelector('small');if(!s){s=el('small');b.append(s)}s.textContent=apiSummary(k)});
  const n=readLog().length;const lb=wrap.querySelector('[data-view="log"] .set-txt');let s=lb.querySelector('small');if(!s){s=el('small');lb.append(s)}s.textContent=n?n+' 条记录':'没有记录';
  const p=profile();$('setName').textContent=p.name||'我';$('setQQ').textContent='QQ号：'+(p.account&&p.account!=='local-user'?p.account:'未填写');paintAvatar($('setAvatar'),p)}

 /* ---------- 个人资料（与通讯「我」同步） ---------- */
 function profile(){try{return comm.profile}catch{return {name:'我',account:''}}}
 function paintAvatar(node,p){node.replaceChildren();if(p.avatar&&/^data:image\//.test(p.avatar)){const i=el('img');i.src=p.avatar;i.alt='头像';node.append(i)}else node.textContent=(p.name||'我').slice(0,1)}
 let pendingAvatar;
 function fillProfile(){const p=profile();pendingAvatar=p.avatar||'';$('setNameInput').value=p.name||'';$('setQQInput').value=p.account&&p.account!=='local-user'?p.account:'';paintAvatar($('setAvatarBig'),{...p,avatar:pendingAvatar});$('setProfileStatus').textContent=''}
 $('setAvatarFile').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const img=new Image();const url=URL.createObjectURL(f);img.onload=()=>{const s=Math.min(1,256/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);pendingAvatar=c.toDataURL('image/jpeg',.85);URL.revokeObjectURL(url);paintAvatar($('setAvatarBig'),{name:$('setNameInput').value,avatar:pendingAvatar});$('setProfileStatus').textContent='头像已选好，点「保存」生效。'};img.onerror=()=>{$('setProfileStatus').textContent='这张图片读不出来，换一张试试。'};img.src=url;e.target.value=''});
 $('setAvatarClear').addEventListener('click',()=>{pendingAvatar='';paintAvatar($('setAvatarBig'),{name:$('setNameInput').value});$('setProfileStatus').textContent='已改回文字头像，点「保存」生效。'});
 $('setProfileForm').addEventListener('submit',e=>{e.preventDefault();const name=$('setNameInput').value.trim();if(!name){$('setProfileStatus').textContent='姓名不能为空。';return}
  const qq=$('setQQInput').value.trim();if(qq&&!/^\d{5,12}$/.test(qq)){$('setProfileStatus').textContent='QQ号是 5 到 12 位数字。';return}
  try{comm.profile.name=name;comm.profile.account=qq||'local-user';if(pendingAvatar)comm.profile.avatar=pendingAvatar;else delete comm.profile.avatar;commPersist();if(typeof renderComm==='function')renderComm();$('setProfileStatus').textContent='已保存。';renderMain()}catch(err){$('setProfileStatus').textContent='保存失败：'+err.message}});

 /* ---------- API 表单 ---------- */
 function fillProviders(select,kind,current){select.replaceChildren();PROVIDERS[kind].forEach(([n,u])=>{const o=el('option','',n);o.value=n;o.dataset.url=u;select.append(o)});select.value=current&&PROVIDERS[kind].some(p=>p[0]===current)?current:guess(kind,null)}
 function guess(kind,base){const b=base||'';const hit=PROVIDERS[kind].find(([n,u])=>u&&b.startsWith(u));return hit?hit[0]:'自定义'}
 function hookProvider(select,baseInput,kind){select.addEventListener('change',()=>{const u=select.selectedOptions[0].dataset.url;if(u)baseInput.value=u;if(!u)baseInput.focus()});baseInput.addEventListener('change',()=>{select.value=guess(kind,baseInput.value)})}
 function modelPicker(box,input,ids){box.replaceChildren();box.hidden=false;const head=el('div','set-models-head');head.append(el('small','','共 '+ids.length+' 个，点一下选用'));const f=el('input');f.placeholder='搜索模型';head.append(f);box.append(head);const list=el('div','set-models-list');box.append(list);
  const draw=()=>{list.replaceChildren();ids.filter(i=>i.toLowerCase().includes(f.value.toLowerCase())).slice(0,200).forEach(id=>{const b=el('button','',id);b.type='button';b.onclick=()=>{input.value=id;box.hidden=true};list.append(b)})};f.oninput=draw;draw()}
 // 文字
 const tBase=$('apiBase'),tKey=$('apiKey'),tModel=$('apiModel');
 fillProviders(sel,'text',jget(PROVIDER_KEY,'')||guess('text',tBase.value));hookProvider(sel,tBase,'text');
 form.addEventListener('submit',()=>jset(PROVIDER_KEY,sel.value),true);
 pull.addEventListener('click',async()=>{const base=tBase.value,key=tKey.value.trim();if(!base||!key){st.textContent='先填 URL 和 key。';return}st.textContent='正在拉取模型…';pull.disabled=true;try{const ids=await listModels(base,key);modelPicker(models,tModel,ids);st.textContent='拉取到 '+ids.length+' 个模型。'}catch(e){st.textContent='拉取失败：'+e.message;addLog('文字 API',e.message)}finally{pull.disabled=false}});
 bt.addEventListener('click',async()=>{const base=tBase.value,key=tKey.value.trim(),model=tModel.value.trim();if(!base||!key||!model){st.textContent='URL、key、模型都要填。';return}st.textContent='正在测试…';bt.disabled=true;const t0=Date.now();
  try{checkUrl(clean(base));const j=await req(base,key,'/chat/completions',{method:'POST',body:JSON.stringify({model,messages:[{role:'user',content:'只回复：好'}],max_tokens:16,stream:false})},60000);const r=j.choices&&j.choices[0]&&j.choices[0].message;st.textContent=r?'连接成功（'+((Date.now()-t0)/1000).toFixed(1)+' 秒）。还没保存的话记得点「保存」。':'连上了，但返回格式不对，请检查模型。'}
  catch(e){st.textContent='测试失败：'+e.message;addLog('文字 API',e.message)}finally{bt.disabled=false}});
 bp.addEventListener('click',()=>savePreset('text',{provider:sel.value,base:clean(tBase.value),key:tKey.value.trim(),model:tModel.value.trim()},st));
 // 图像、语音
 ['sub','image','voice'].forEach(kind=>{
  const f=$('f-'+kind),s=f.querySelector('.set-status'),c=jget(CFG_KEY[kind],{});
  f.base.value=c.base||'';f.key.value=c.key||'';f.model.value=c.model||'';if(f.voice)f.voice.value=c.voice||'';
  fillProviders(f.provider,kind,c.provider||guess(kind,c.base));hookProvider(f.provider,f.base,kind);
  const box=f.querySelector('.set-models');
  f.querySelector('.set-pull').addEventListener('click',async e=>{if(!f.base.value||!f.key.value){s.textContent='先填 URL 和 key。';return}s.textContent='正在拉取模型…';e.target.disabled=true;try{const ids=await listModels(f.base.value,f.key.value.trim());modelPicker(box,f.model,ids);s.textContent='拉取到 '+ids.length+' 个模型。'}catch(err){s.textContent='拉取失败：'+err.message;addLog(KIND_NAME[kind],err.message)}finally{e.target.disabled=false}});
  f.addEventListener('submit',e=>{e.preventDefault();try{const base=clean(f.base.value);if(!base)throw new Error('请填写 URL。');checkUrl(base);if(!f.key.value.trim())throw new Error('请填写 key。');
   if(jset(CFG_KEY[kind],{provider:f.provider.value,base,key:f.key.value.trim(),model:f.model.value.trim(),voice:f.voice?f.voice.value.trim():undefined}))s.textContent='已保存在本机。'}catch(err){s.textContent='没保存：'+err.message}});
  f.querySelector('.set-test').addEventListener('click',async e=>{if(!f.base.value||!f.key.value){s.textContent='先填 URL 和 key。';return}s.textContent='正在测试…';e.target.disabled=true;
   try{checkUrl(clean(f.base.value));const ids=await listModels(f.base.value,f.key.value.trim());const m=f.model.value.trim();s.textContent='连接成功，密钥可用'+(m?(ids.includes(m)?'，模型「'+m+'」存在。':'，但列表里没找到模型「'+m+'」，请检查。'):'。')+'（没有真的生成'+(kind==='image'?'图片':kind==='sub'?'文字':'语音')+'，不扣费）'}
   catch(err){s.textContent='测试失败：'+err.message;addLog(KIND_NAME[kind],err.message)}finally{e.target.disabled=false}});
  f.querySelector('.set-preset').addEventListener('click',()=>savePreset(kind,{provider:f.provider.value,base:clean(f.base.value),key:f.key.value.trim(),model:f.model.value.trim(),voice:f.voice?f.voice.value.trim():undefined},s));
  f.querySelector('.set-off').addEventListener('click',()=>{if(!confirm('清除'+KIND_NAME[kind]+'的设置？'))return;if(!resetStorage(CFG_KEY[kind])){s.textContent='清除失败，原始数据未更改。';return}f.reset();fillProviders(f.provider,kind,'');s.textContent='已清除。';f.querySelectorAll('input,select,button').forEach(control=>control.disabled=false)});
  renderPresets(kind);
 });

 /* 时间 */
 function fillTime(){const t=timeCfg();$('setTimeAware').checked=t.aware;$('setTimeCustom').hidden=t.aware;$('setTimeFlow').checked=t.flow;
  const d=window.snowTime.now();const pad=n=>String(n).padStart(2,'0');$('setTimeValue').value=t.custom&&!t.aware?`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`:(t.custom||`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);$('setTimeStatus').textContent=''}
 $('setTimeAware').addEventListener('change',e=>{$('setTimeCustom').hidden=e.target.checked});
 $('setTimeReset').addEventListener('click',()=>{if(!confirm('恢复默认真实时间设置？这会清除当前时间配置。'))return;if(resetStorage(TIME_KEY)){fillTime();if(window.snowClock)window.snowClock()}});
 $('setTimeSave').addEventListener('click',()=>{const aware=$('setTimeAware').checked,custom=$('setTimeValue').value;
  if(!aware&&(!custom||isNaN(new Date(custom).getTime()))){$('setTimeStatus').textContent='请选一个自定义时间。';return}
  if(jset(TIME_KEY,{aware,custom,flow:$('setTimeFlow').checked,setAt:Date.now()})){$('setTimeStatus').textContent=aware?'已保存：使用真实时间。':'已保存：现在是 '+window.snowTime.now().toLocaleString('zh-CN',{hour12:false})+'。';if(window.snowClock)window.snowClock()}});
 /* 状态栏 */
 $('setStatusShow').addEventListener('change',e=>{if(jset(STATUS_KEY,{show:e.target.checked}))applyStatus();else e.target.checked=statusShown()});
 $('setStatusReset').addEventListener('click',()=>{if(!confirm('恢复默认显示顶部状态栏？这会清除当前状态栏配置。'))return;if(resetStorage(STATUS_KEY)){$('setStatusShow').disabled=false;$('setStatusShow').checked=true;applyStatus()}});
 /* 预设 */
 function savePreset(kind,p,s){if(!p.base||!p.model){s.textContent='URL 和模型填好后才能设为预设。';return}const name=prompt('给这个预设起个名字',(p.provider||'')+' '+p.model);if(!name||!name.trim())return;const all=jget(PRESET_KEY,{});const list=(all[kind]||[]).filter(x=>x.name!==name.trim());list.push({...p,name:name.trim().slice(0,30)});all[kind]=list.slice(-20);if(jset(PRESET_KEY,all)){s.textContent='已存为预设「'+name.trim()+'」。';renderPresets(kind)}}
 function renderPresets(kind){const f=kind==='text'?form:$('f-'+kind);const box=f.querySelector('.set-presets');box.replaceChildren();const list=(jget(PRESET_KEY,{})[kind])||[];if(!list.length)return;box.append(el('small','','我的预设（点名字套用，再点「保存」）'));
  list.forEach(p=>{const r=el('div','set-chip');const b=el('button','',p.name);b.type='button';b.onclick=()=>{if(kind==='text'){tBase.value=p.base;tKey.value=p.key||'';tModel.value=p.model;sel.value=p.provider||guess('text',p.base);st.textContent='已套用「'+p.name+'」，点「保存」生效。'}else{f.base.value=p.base;f.key.value=p.key||'';f.model.value=p.model;if(f.voice)f.voice.value=p.voice||'';f.provider.value=p.provider||guess(kind,p.base);f.querySelector('.set-status').textContent='已套用「'+p.name+'」，点「保存」生效。'}};
   const x=el('button','set-chip-x','×');x.type='button';x.setAttribute('aria-label','删除预设');x.onclick=()=>{if(!confirm('删除预设「'+p.name+'」？'))return;const all=jget(PRESET_KEY,{});all[kind]=(all[kind]||[]).filter(y=>y.name!==p.name);jset(PRESET_KEY,all);renderPresets(kind)};r.append(b,x);box.append(r)})}

 /* ---------- 备份 ---------- */
 // Include main app domains plus standalone widget keys and the theater page's mirrored storage.
 const OURS=/^(little-phone|snowfall|snow-|calendar|schedule\.|gomoku|tarot|wallet|music|profiles|notes|pw|pl|dc|ntText$|nw|wk|rain_theater_studio_v1$|theater_theme$)/i;
 const SECRET=/api-v1$|mcp-v1$|api-presets-v1$|music-v1$/i;
 const API_SECRET_KEYS=new Set(['little-phone-api-v1','snowfall-sub-api-v1','snowfall-image-api-v1','snowfall-voice-api-v1']);
 const PHOTO_DB='snowfall-calendar-photo-v1',PHOTO_STORE='images',PHOTO_KEY='background';
 function openPhotoDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open(PHOTO_DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(PHOTO_STORE))req.result.createObjectStore(PHOTO_STORE)};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('无法打开日历图片存储'))})}
 async function readCalendarPhoto(){const db=await openPhotoDb();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(PHOTO_STORE,'readonly'),req=tx.objectStore(PHOTO_STORE).get(PHOTO_KEY);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error||new Error('无法读取日历图片'))})}finally{db.close()}}
 async function writeCalendarPhoto(blob){const db=await openPhotoDb();try{await new Promise((resolve,reject)=>{const tx=db.transaction(PHOTO_STORE,'readwrite'),store=tx.objectStore(PHOTO_STORE);if(blob)store.put(blob,PHOTO_KEY);else store.delete(PHOTO_KEY);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('日历图片恢复失败'));tx.onerror=()=>reject(tx.error||new Error('日历图片恢复失败'))})}finally{db.close()}}
 function blobToDataUrl(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||new Error('无法读取日历图片'));reader.readAsDataURL(blob)})}
 function dataUrlToBlob(photo){if(typeof photo.dataUrl!=='string'||photo.dataUrl.length>28*1024*1024)throw new Error('日历图片备份超过大小限制。');const match=/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo.dataUrl);if(!match||match[1]!==photo.type)throw new Error('日历图片数据格式无效。');const raw=atob(match[2]),bytes=new Uint8Array(raw.length);if(bytes.length>20*1024*1024)throw new Error('日历图片备份超过 20 MB。');for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return new Blob([bytes],{type:photo.type})}

 function backupRecord(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)}
 function backupImage(v){return typeof v==='string'&&v.length<=3*1024*1024&&v.startsWith('data:image/')&&/;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)}
 function validBackupGomoku(value){
  if(!Array.isArray(value)||value.length>225)return false;
  const grid=Array(225).fill(0),N=15;
  const win=(r,c,p)=>[[1,0],[0,1],[1,1],[1,-1]].some(([dr,dc])=>{
   let count=1;
   for(const sign of [-1,1]){let y=r+dr*sign,x=c+dc*sign;while(y>=0&&y<N&&x>=0&&x<N&&grid[y*N+x]===p){count++;y+=dr*sign;x+=dc*sign}}
   return count>=5;
  });
  for(let i=0;i<value.length;i++){
   const m=value[i];if(!Number.isInteger(m)||m<0||m>=225||grid[m])return false;
   const p=i%2+1;grid[m]=p;
   if(win(Math.floor(m/15),m%15,p)&&i!==value.length-1)return false;
  }
  return true;
 }
 function validBackupDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const [y,m,d]=v.split('-').map(Number),date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d}
 function validBackupLayout(v){
  if(!backupRecord(v)||![3,4].includes(v.version)||!Number.isInteger(v.pages)||v.pages<1||v.pages>1000||!backupRecord(v.items))return false;
  if(v.current!==undefined&&(!Number.isInteger(v.current)||v.current<0||v.current>=v.pages))return false;
  const position=(p,defaultSize)=>{if(!backupRecord(p)||!Number.isInteger(p.page)||p.page<0||p.page>=v.pages||!Number.isInteger(p.x)||p.x<0||p.x>=4||!Number.isInteger(p.y)||p.y<0||p.y>=6)return false;const w=p.w===undefined&&defaultSize?1:p.w,h=p.h===undefined&&defaultSize?1:p.h;return Number.isInteger(w)&&w>=1&&w<=4&&Number.isInteger(h)&&h>=1&&h<=6&&p.x+w<=4&&p.y+h<=6};
  for(const [id,p] of Object.entries(v.items)){if(v.version===4&&!id.startsWith('app:'))return false;if(!position(p,true))return false}
  if(v.version===3)return (v.removedWidgets===undefined||(Array.isArray(v.removedWidgets)&&v.removedWidgets.every(x=>typeof x==='string')))&&(v.widgetSettings===undefined||(backupRecord(v.widgetSettings)&&Object.values(v.widgetSettings).every(backupRecord)));
  if(!backupRecord(v.widgets))return false;
  return Object.entries(v.widgets).every(([id,w])=>id.startsWith('widget:')&&backupRecord(w)&&typeof w.typeId==='string'&&w.typeId.length>0&&Number.isInteger(w.w)&&w.w>=1&&w.w<=4&&Number.isInteger(w.h)&&w.h>=1&&w.h<=6&&typeof w.removed==='boolean'&&position(w,false)&&(w.settings===undefined||backupRecord(w.settings)));
 }
 function validBackupTheme(v){
  if(!backupRecord(v))return false;
  const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
  if(v.title!==undefined&&(typeof v.title!=='string'||v.title.length>30))return false;
  if(v.subtitle!==undefined&&(typeof v.subtitle!=='string'||v.subtitle.length>60))return false;
  if(v.bg!==undefined&&!(v.bg==='wallpaper'||v.bg==='custom'||color(v.bg)))return false;
  if(v.solid!==undefined&&!color(v.solid))return false;
  if(v.icon!==undefined&&!color(v.icon))return false;
  if(v.size!==undefined&&!['14','16','18'].includes(v.size))return false;
  if(v.wallpaper!==undefined&&v.wallpaper!==''&&!backupImage(v.wallpaper))return false;
  if(v.bg==='custom'&&!backupImage(v.wallpaper))return false;
  if(v.css!==undefined&&typeof v.css!=='string')return false;
  if(v.apps!==undefined&&(!backupRecord(v.apps)||!Object.values(v.apps).every(a=>backupRecord(a)&&
    (a.image===undefined||a.image===''||backupImage(a.image))&&(a.css===undefined||typeof a.css==='string')&&
    (a.shape===undefined||['default','round','square','diamond','hexagon','custom'].includes(a.shape))&&
    (a.shapeCSS===undefined||(typeof a.shapeCSS==='string'&&a.shape==='custom'))&&(a.shape!=='custom'||typeof a.shapeCSS==='string'))))return false;
  return true;
 }
 function validBackupCalendarPrefs(v){
  return backupRecord(v)&&(v.version===undefined||v.version===1)&&(v.caption===undefined||(typeof v.caption==='string'&&v.caption.length<=120))&&
   (v.manualDate===undefined||v.manualDate===null||v.manualDate===''||validBackupDate(v.manualDate))&&
   (v.decorations===undefined||(backupRecord(v.decorations)&&Object.entries(v.decorations).every(([date,d])=>validBackupDate(date)&&backupRecord(d)&&
    (d.emoji===undefined||typeof d.emoji==='string')&&(d.color===undefined||d.color===null||/^#[0-9a-f]{6}$/i.test(d.color))&&
    (d.bold===undefined||typeof d.bold==='boolean')&&(d.dot===undefined||typeof d.dot==='boolean')&&(d.note===undefined||typeof d.note==='string'))));
 }
 function validBackupJSON(k,v){
  if(k.startsWith('tarot_')&&v===null)return true;
  if(k===LOG_KEY||Object.values(CFG_KEY).includes(k)||k===PRESET_KEY||k===PROVIDER_KEY||k===TIME_KEY||k===STATUS_KEY)return validStored(k,v);
  if(k==='little-phone-api-v1')return backupRecord(v)&&(v.enabled===undefined||typeof v.enabled==='boolean')&&['base','model','key'].every(x=>v[x]===undefined||typeof v[x]==='string')&&(v.remember===undefined||typeof v.remember==='boolean');
  if(k==='snowfall-worldbook-v1')return backupRecord(v)&&Array.isArray(v.books)&&v.books.every(b=>backupRecord(b)&&(b.entries===undefined||Array.isArray(b.entries))&&(b.roles===undefined||Array.isArray(b.roles))&&(b.entries||[]).every(e=>backupRecord(e)));
  if(k==='snowfall-memory-v1')return backupRecord(v)&&backupRecord(v.roles)&&(v.settings===undefined||(backupRecord(v.settings)&&(v.settings.auto===undefined||typeof v.settings.auto==='boolean')&&(v.settings.every===undefined||Number.isFinite(v.settings.every))))&&Object.values(v.roles).every(r=>backupRecord(r)&&(r.mems===undefined||Array.isArray(r.mems))&&(r.events===undefined||Array.isArray(r.events))&&(r.core===undefined||typeof r.core==='string')&&(r.bookmark===undefined||backupRecord(r.bookmark))&&(r.sumAt===undefined||Number.isFinite(r.sumAt)));
  if(k==='snowfall-wardrobe-v1')return backupRecord(v)&&Array.isArray(v.items)&&(v.cats===undefined||Array.isArray(v.cats))&&v.items.every(backupRecord)&&(v.cats||[]).every(c=>backupRecord(c)&&(c.roles===undefined||Array.isArray(c.roles)));
  if(k==='snowfall-mcp-v1')return backupRecord(v)&&Array.isArray(v.servers)&&(v.proxy===undefined||typeof v.proxy==='string')&&v.servers.every(x=>backupRecord(x)&&typeof x.id==='string'&&typeof x.name==='string'&&typeof x.url==='string'&&(x.token===undefined||typeof x.token==='string')&&(x.enabled===undefined||typeof x.enabled==='boolean')&&(x.proxy===undefined||typeof x.proxy==='boolean'));
  if(k==='snowfall-masks-v1')return backupRecord(v)&&Array.isArray(v.list)&&(v.current===undefined||typeof v.current==='string')&&v.list.every(x=>backupRecord(x)&&typeof x.id==='string'&&(x.name===undefined||typeof x.name==='string')&&(x.fields===undefined||backupRecord(x.fields))&&(x.refs===undefined||Array.isArray(x.refs)));
  if(k==='snowfall-gomoku-v1')return validBackupGomoku(v);
  if(k==='snowfall-wallet-v1')return backupRecord(v)&&v.version===1&&Number.isSafeInteger(v.balance)&&v.balance>=0&&(v.hidden===undefined||typeof v.hidden==='boolean')&&Array.isArray(v.transactions)&&v.transactions.every(x=>backupRecord(x)&&typeof x.id==='string'&&['topup','transfer'].includes(x.type)&&['in','out'].includes(x.direction)&&Number.isSafeInteger(x.amount)&&x.amount>0&&Number.isFinite(x.time)&&(x.balance===undefined||(Number.isSafeInteger(x.balance)&&x.balance>=0))&&(x.recipient===undefined||typeof x.recipient==='string')&&(x.recipientId===undefined||typeof x.recipientId==='string'))&&Array.isArray(v.cards)&&v.cards.every(x=>{if(!backupRecord(x)||typeof x.id!=='string'||!['debit','credit','member'].includes(x.type)||typeof x.name!=='string'||!/^[0-9]{4}$/.test(x.last4||''))return false;if(x.type==='credit')return Number.isSafeInteger(x.limit)&&x.limit>=0&&Number.isSafeInteger(x.used)&&x.used>=0&&x.used<=x.limit&&Number.isInteger(x.due)&&x.due>=1&&x.due<=28;if(x.type==='member')return typeof x.level==='string'&&Number.isSafeInteger(x.points)&&x.points>=0&&typeof x.benefits==='string';return true});
  if(k==='snowfall-music-v1')return backupRecord(v)&&(v.api===undefined||typeof v.api==='string')&&(v.cookie===undefined||typeof v.cookie==='string')&&(v.user===undefined||v.user===null||(backupRecord(v.user)&&(v.user.id===undefined||Number.isFinite(+v.user.id))&&(v.user.nickname===undefined||typeof v.user.nickname==='string')))&&(v.queue===undefined||(Array.isArray(v.queue)&&v.queue.length<=300&&v.queue.every(x=>backupRecord(x)&&Number.isFinite(+x.id)&&+x.id>0&&(x.name===undefined||typeof x.name==='string')&&(x.artist===undefined||typeof x.artist==='string')&&(x.cover===undefined||typeof x.cover==='string')&&(x.dt===undefined||Number.isFinite(+x.dt)))))&&(v.index===undefined||(Number.isInteger(v.index)&&v.index>=-1&&v.index<(v.queue||[]).length));
  if(k==='snowfall-char-profiles-v1'){if(!Array.isArray(v))return false;const ids=new Set();return v.every(x=>{if(!backupRecord(x)||typeof x.id!=='string'||!x.id||ids.has(x.id))return false;ids.add(x.id);return (x.name===undefined||typeof x.name==='string'||typeof x.name==='number')&&(x.gender===undefined||typeof x.gender==='string'||typeof x.gender==='number')&&(x.setting===undefined||typeof x.setting==='string'||typeof x.setting==='number')&&(x.image===undefined||typeof x.image==='string')&&(x.face===undefined||typeof x.face==='string')&&(x.commId===undefined||typeof x.commId==='string')&&(x.refs===undefined||Array.isArray(x.refs))&&(x.updatedAt===undefined||Number.isFinite(x.updatedAt))})}
  if(k==='snowfall-inswidgets-v1')return backupRecord(v)&&(v.todo===undefined||(Array.isArray(v.todo)&&v.todo.length<=8&&v.todo.every(x=>backupRecord(x)&&typeof x.t==='string'&&x.t.length<=24&&typeof x.d==='boolean')))&&(v.polaroid===undefined||(backupRecord(v.polaroid)&&(v.polaroid.img===undefined||v.polaroid.img===''||backupImage(v.polaroid.img))&&(v.polaroid.cap===undefined||(typeof v.polaroid.cap==='string'&&v.polaroid.cap.length<=16))));
  if(k==='snowfall-css-presets-v1')return backupRecord(v)&&Object.values(v).every(list=>Array.isArray(list)&&list.length<=50&&list.every(x=>backupRecord(x)&&typeof x.name==='string'&&x.name.length<=30&&typeof x.css==='string'&&(x.at===undefined||Number.isFinite(x.at))));
  if(k==='snowfall-theme-sets-v1')return backupRecord(v)&&Object.values(v).every(list=>Array.isArray(list)&&list.length<=30&&list.every(x=>backupRecord(x)&&typeof x.name==='string'&&backupRecord(x.data)));
  if(['snowfall-desktop-parts-v1','snowfall-comm-parts-v1','snowfall-encounter-parts-v1'].includes(k))return backupRecord(v)&&Object.entries(v).every(([key,value])=>key==='bgImage'?k==='snowfall-comm-parts-v1'&&backupImage(value):typeof value==='string');
  if(k==='schedule.calendar.v1')return Array.isArray(v)&&v.every(x=>backupRecord(x)&&typeof x.id==='string'&&validBackupDate(x.date)&&typeof x.title==='string'&&(x.note===undefined||x.note===null||typeof x.note==='string'));
  if(k==='schedule.calendar.preferences.v1')return validBackupCalendarPrefs(v);
  if(k==='tarot_history_v1')return Array.isArray(v)&&v.length<=30&&v.every(x=>backupRecord(x)&&Number.isFinite(x.ts)&&typeof x.spread==='string'&&typeof x.q==='string'&&Array.isArray(x.cards)&&x.cards.length<=12&&x.cards.every(c=>backupRecord(c)&&typeof c.key==='string'&&typeof c.pos==='string'&&typeof c.rev==='boolean'));
  if(k==='tarot_daily_v1')return backupRecord(v)&&typeof v.date==='string'&&typeof v.key==='string'&&typeof v.rev==='boolean';
  if(k==='tarot_flip_v1')return v==='manual'||v==='auto';
  if(k==='tarot_spreads_v1')return Array.isArray(v)&&v.length<=50&&v.every(x=>backupRecord(x)&&typeof x.id==='string'&&typeof x.name==='string'&&Array.isArray(x.positions)&&x.positions.length>=1&&x.positions.length<=12&&x.positions.every(p=>typeof p==='string'&&p.length>0));
  if(k==='tarot_interp_v1')return backupRecord(v)&&(v.mode===undefined||['standard','custom','char'].includes(v.mode))&&(v.name===undefined||typeof v.name==='string')&&(v.persona===undefined||typeof v.persona==='string')&&(v.charVer===undefined||['serious','fun'].includes(v.charVer))&&(v.charStyle===undefined||typeof v.charStyle==='string');
  if(k==='rain_theater_studio_v1')return backupRecord(v)&&['files','categories','history','running','kkChats'].every(x=>v[x]===undefined||Array.isArray(v[x]));
  if(k==='snowfall-app-timetable-v1')return Boolean(window.snowfallTimetableRecord?.validRecord(v));
  if(k==='snowfall-app-notes-demo-v1')return backupRecord(v)&&(v.title===undefined||typeof v.title==='string')&&(v.body===undefined||typeof v.body==='string')&&(v.savedAt===undefined||Number.isFinite(v.savedAt));
  if(k==='snowfall-desktop-layout-v3'||k==='snowfall-desktop-layout-v4')return validBackupLayout(v);
  if(k==='little-phone-beauty-v1')return validBackupTheme(v);
  if(k==='little-phone-communications-v1'||k==='little-phone-demo-v1'||k==='little-phone-encounter-v1')return backupRecord(v)||Array.isArray(v);
  if(k==='theater_theme')return typeof v==='string'||backupRecord(v);
  return backupRecord(v)||Array.isArray(v);
 }
 function validBackupEntry(k,raw){
  if(typeof raw!=='string')return false;
  if(['ntText','nwText','nwContent','wkTitle','plTxt'].includes(k)||/^pwName\d+$/i.test(k)||k==='snowfall-theater-char-v1')return true;
  if(k==='nwColor')return /^#[0-9a-f]{6}$/i.test(raw);
  if(/^wkDone-/.test(k))return /^[01]{7}$/.test(raw);
  if(/^(dcImg|plImg|pwImg)\d+$/i.test(k))return raw===''||backupImage(raw);
  if(k==='schedule.reminded.date')return raw===''||validBackupDate(raw);
  if(k==='tarot_flip_v1'&&(raw==='manual'||raw==='auto'))return true;
  let value;try{value=JSON.parse(raw)}catch{return false}
  return validBackupJSON(k,value);
 }
 function strip(k,v){try{const o=JSON.parse(v);if(API_SECRET_KEYS.has(k)){o.key='';if(k==='little-phone-api-v1')o.remember=false}if(k===PRESET_KEY)Object.values(o).forEach(l=>Array.isArray(l)&&l.forEach(x=>{if(x)x.key=''}));if(/mcp-v1$/.test(k))(o.servers||[]).forEach(x=>{x.token='';x.url=String(x.url||'').replace(/([?&](?:key|token|api[_-]?key|access_token)=)[^&]*/ig,'$1')});if(/music-v1$/.test(k))o.cookie='';return JSON.stringify(o)}catch{if(SECRET.test(k)||/music-v1$/.test(k))throw new Error('检测到无法解析的密钥数据。为避免静默丢失，请勾选「包含密钥」后再导出；备份文件含密钥，请妥善保管。');return v}}
 function preserveSecrets(k,v){const raw=localStorage.getItem(k);if(!raw)return v;try{const o=JSON.parse(v),c=JSON.parse(raw);if(API_SECRET_KEYS.has(k)){if(c.key){o.key=c.key;if(k==='little-phone-api-v1')o.remember=c.remember}}else if(k===PRESET_KEY){Object.values(o).forEach(list=>Array.isArray(list)&&list.forEach(x=>{const old=Object.values(c).flat().find(y=>y&&(y.id&&y.id===x.id||y.name&&y.name===x.name));if(old&&old.key)x.key=old.key}))}else if(/mcp-v1$/.test(k)){(o.servers||[]).forEach(x=>{const old=(c.servers||[]).find(y=>y&&(y.id&&y.id===x.id||y.name&&y.name===x.name));if(old){if(old.token)x.token=old.token;if(old.url&&/[?&](?:key|token|api[_-]?key|access_token)=/i.test(old.url))x.url=old.url}})}else if(/music-v1$/.test(k)&&c.cookie)o.cookie=c.cookie;return JSON.stringify(o)}catch{return v}}

 $('setExport').addEventListener('click',async()=>{try{const inc=$('setIncKeys').checked,data={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!OURS.test(k)||k===LOG_KEY)continue;let v=localStorage.getItem(k);if(!inc&&(SECRET.test(k)||/music-v1$/.test(k)))v=strip(k,v);data[k]=v}
  const commStore=window.snowfallCommStore;if(commStore&&typeof commStore.exportRaw==='function')data['little-phone-communications-v1']=await commStore.exportRaw();
  const photo=await readCalendarPhoto();if(photo&&(!(photo instanceof Blob)||!['image/webp','image/jpeg','image/png'].includes(photo.type)||photo.size>20*1024*1024))throw new Error('日历背景图片数据无法识别或超过 20 MB，未导出不完整备份。');const calendarPhoto=photo?{type:photo.type,dataUrl:await blobToDataUrl(photo)}:null;
  const out={app:'雪落机',version:1,exportedAt:new Date().toISOString(),includesKeys:inc,data,calendarPhoto};const blob=new Blob([JSON.stringify(out)],{type:'application/json'});const a=el('a');a.href=URL.createObjectURL(blob);const d=new Date();a.download='雪落机备份-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'.json';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
  $('setDataStatus').textContent='已导出 '+Object.keys(data).length+' 项本地数据'+(photo?'及 1 张日历图片':'')+'，大小约 '+Math.ceil(blob.size/1024)+' KB。文件在手机的「下载」里。'+(inc?'里面有密钥，别发给别人。':'')}catch(err){$('setDataStatus').textContent='导出失败：'+err.message;addLog('导出',err.message)}});
 $('setImport').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const j=JSON.parse(await f.text());if(!j||j.app!=='雪落机'||j.version!==1||!j.data||typeof j.data!=='object'||Array.isArray(j.data)||typeof j.includesKeys!=='boolean')throw new Error('备份文件结构无效或版本不受支持。');
  if(Object.keys(j.data).some(k=>OURS.test(k)&&typeof j.data[k]!=='string'))throw new Error('备份中存在损坏的数据项。');
  const hasPhoto=Object.prototype.hasOwnProperty.call(j,'calendarPhoto');if(hasPhoto&&j.calendarPhoto!==null&&(!j.calendarPhoto||typeof j.calendarPhoto!=='object'||!['image/webp','image/jpeg','image/png'].includes(j.calendarPhoto.type)||typeof j.calendarPhoto.dataUrl!=='string'))throw new Error('日历图片备份结构无效。');
  const photoBlob=hasPhoto&&j.calendarPhoto?dataUrlToBlob(j.calendarPhoto):null;
  if(photoBlob&&photoBlob.size>20*1024*1024)throw new Error('日历图片备份超过 20 MB。');
  const keys=Object.keys(j.data).filter(k=>OURS.test(k)&&typeof j.data[k]==='string');
  const invalidKeys=keys.filter(k=>!validBackupEntry(k,j.data[k]));
  if(invalidKeys.length)throw new Error('备份数据项结构无效，未执行任何写入：'+invalidKeys.join('、'));
  if(!keys.length&&!hasPhoto)throw new Error('备份里没有内容。');
  if(!confirm('导入会用备份覆盖这台手机上的 '+keys.length+' 项内容'+(hasPhoto?'及日历背景图片':'')+'（导出时间 '+(j.exportedAt||'未知').slice(0,10)+'）。确定吗？'))return;
  // Snapshot all destinations before the first write; compensate if either storage write fails.
  const updates=keys.map(k=>({key:k,value:!j.includesKeys&&(SECRET.test(k)||/music-v1$/.test(k))?preserveSecrets(k,j.data[k]):j.data[k]}));
  const commKey='little-phone-communications-v1',commStore=window.snowfallCommStore;
  const before=new Map(keys.filter(k=>k!==commKey).map(k=>[k,localStorage.getItem(k)]));
  if(keys.includes(commKey)){
   if(!commStore||typeof commStore.exportRaw!=='function'||typeof commStore.restoreRaw!=='function')throw new Error('通讯存储不可用，未执行任何写入。');
   before.set(commKey,await commStore.exportRaw());
  }
  const photoBefore=hasPhoto?await readCalendarPhoto():null,written=[];
  try{for(const item of updates){if(item.key==='little-phone-api-v1'){const owner=window.snowfallApiConfig;if(!owner||typeof owner.restoreRaw!=='function'||!owner.restoreRaw(item.value))throw new Error('主文字 API 配置恢复失败')}else if(item.key===commKey){
   // 全量写入可能已成功，而快照写入失败；也要回滚本次尝试。
   written.push(item.key);
   if(!await commStore.restoreRaw(item.value))throw new Error('通讯数据恢复失败');
   continue;
  }else localStorage.setItem(item.key,item.value);written.push(item.key)}if(hasPhoto)await writeCalendarPhoto(photoBlob)}
  catch(writeError){const rollbackFailed=[];for(let i=written.length-1;i>=0;i--){const key=written[i],previous=before.get(key);try{if(key==='little-phone-api-v1'){const owner=window.snowfallApiConfig;if(!owner||typeof owner.restoreRawForRollback!=='function'||!owner.restoreRawForRollback(previous))throw new Error('主文字 API 配置回滚失败')}else if(key===commKey){if(previous===null)localStorage.removeItem(key);else if(!await commStore.restoreRaw(previous))throw new Error('通讯数据回滚失败')}else if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous)}catch{rollbackFailed.push(key)}}if(hasPhoto){try{await writeCalendarPhoto(photoBefore)}catch{rollbackFailed.push('日历背景图片')}}if(rollbackFailed.length)throw new Error('导入中断；自动恢复时以下项目失败：'+rollbackFailed.join('、')+'。请保留原备份并先导出当前状态。原始错误：'+writeError.message);throw new Error('导入中断，已恢复导入前的数据。原始错误：'+writeError.message)}
  alert('导入完成，马上刷新。');location.reload()}catch(err){$('setDataStatus').textContent='导入失败：'+(err instanceof SyntaxError?'文件已损坏或不是 JSON。':err.message);addLog('导入',err.message)}});
 
/* ---------- 报错日志 ---------- */
 function renderLog(){const box=$('setLogList');box.replaceChildren();const list=readLog().slice().reverse();$('setLogStatus').textContent=list.length?'共 '+list.length+' 条，最新的在上面。最多保留 200 条。':'还没有报错记录。';
  list.forEach(x=>{const d=el('div','set-log-item');d.append(el('small','',new Date(x.t).toLocaleString('zh-CN',{hour12:false})+' · '+x.kind),el('div','',x.text));box.append(d)})}
 $('setLogCopy').addEventListener('click',async()=>{const txt=readLog().map(x=>new Date(x.t).toLocaleString('zh-CN',{hour12:false})+' ['+x.kind+'] '+x.text).join('\n')||'（空）';try{await navigator.clipboard.writeText(txt);$('setLogStatus').textContent='已复制，可以直接粘贴发给我。'}catch{prompt('长按全选复制：',txt)}});
 $('setLogClear').addEventListener('click',()=>{if(!confirm('清空全部报错日志？'))return;if(!resetStorage(LOG_KEY)){$('setLogStatus').textContent='清空失败，原始日志未更改。';return}renderLog()});

 // 原 apiStatus 失败也记一笔
 new MutationObserver(()=>{const t=st.textContent;if(/失败|未保存/.test(t))addLog('文字 API',t)}).observe(st,{childList:true,characterData:true,subtree:true});
 show('main');
}
if(document.readyState==='complete')build();else window.addEventListener('load',build);
})();
