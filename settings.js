/* 雪落机 · 设置 App（按用户手绘稿）：
   设备（头像/姓名/QQ号） · API（文字/图像/语音） · 数据（备份导入与导出） · 其他（报错日志、MCP 工具）。
   文字 API 沿用 app.js 的 #apiForm 与 little-phone-api-v1，聊天、相遇照常使用。 */
(function(){
/* ---------- 报错日志：尽早开始记录 ---------- */
const LOG_KEY='snowfall-errorlog-v1';
function readLog(){try{return JSON.parse(localStorage.getItem(LOG_KEY))||[]}catch{return[]}}
function addLog(kind,text){try{const list=readLog();list.push({t:Date.now(),kind,text:String(text).slice(0,800)});localStorage.setItem(LOG_KEY,JSON.stringify(list.slice(-200)))}catch{}}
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
const jget=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch{return d}};
const jset=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{alert('保存失败：浏览器存储空间不足。');return false}};

/* ---------- 时间敏感 / 状态栏 / 副文字 API（全局可用） ---------- */
const TIME_KEY='snowfall-time-v1',STATUS_KEY='snowfall-statusbar-v1';
function timeCfg(){const t=jget(TIME_KEY,{});return {aware:t.aware!==false,custom:typeof t.custom==='string'?t.custom:'',flow:t.flow!==false,setAt:+t.setAt||Date.now()}}
window.snowTime={
 aware:()=>timeCfg().aware,
 now(){const t=timeCfg();if(t.aware||!t.custom)return new Date();const base=new Date(t.custom).getTime();if(isNaN(base))return new Date();return new Date(base+(t.flow?Date.now()-t.setAt:0))}
};
function statusShown(){return jget(STATUS_KEY,{show:true}).show!==false}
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
  <button type="button" class="set-save" id="setTimeSave">保存</button>
  <p class="hint" id="setTimeStatus" role="status"></p>
  <p class="hint">状态栏、桌面时钟和聊天里角色知道的时间都会跟着这里。</p>
 </div>
</section>
<section class="set-view scroll" data-v="statusbar" hidden>
 <div class="api-form">
  <label class="set-switch-row"><span><b>显示顶部状态栏</b><small>关闭后，屏幕最上面那一行时间和信号就会消失。</small></span><input type="checkbox" id="setStatusShow"></label>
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
 old.after(wrap);old.hidden=true;old.classList.add('set-old');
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
  if(v==='main')renderMain();if(v==='log')renderLog();if(v==='profile')fillProfile();if(v==='text')renderPresets('text');if(v==='time')fillTime();if(v==='statusbar')$('setStatusShow').checked=statusShown();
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
  f.querySelector('.set-off').addEventListener('click',()=>{if(!confirm('清除'+KIND_NAME[kind]+'的设置？'))return;localStorage.removeItem(CFG_KEY[kind]);f.reset();fillProviders(f.provider,kind,'');s.textContent='已清除。'});
  renderPresets(kind);
 });

 /* 时间 */
 function fillTime(){const t=timeCfg();$('setTimeAware').checked=t.aware;$('setTimeCustom').hidden=t.aware;$('setTimeFlow').checked=t.flow;
  const d=window.snowTime.now();const pad=n=>String(n).padStart(2,'0');$('setTimeValue').value=t.custom&&!t.aware?`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`:(t.custom||`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);$('setTimeStatus').textContent=''}
 $('setTimeAware').addEventListener('change',e=>{$('setTimeCustom').hidden=e.target.checked});
 $('setTimeSave').addEventListener('click',()=>{const aware=$('setTimeAware').checked,custom=$('setTimeValue').value;
  if(!aware&&(!custom||isNaN(new Date(custom).getTime()))){$('setTimeStatus').textContent='请选一个自定义时间。';return}
  if(jset(TIME_KEY,{aware,custom,flow:$('setTimeFlow').checked,setAt:Date.now()})){$('setTimeStatus').textContent=aware?'已保存：使用真实时间。':'已保存：现在是 '+window.snowTime.now().toLocaleString('zh-CN',{hour12:false})+'。';if(window.snowClock)window.snowClock()}});
 /* 状态栏 */
 $('setStatusShow').addEventListener('change',e=>{jset(STATUS_KEY,{show:e.target.checked});applyStatus()});
 /* 预设 */
 function savePreset(kind,p,s){if(!p.base||!p.model){s.textContent='URL 和模型填好后才能设为预设。';return}const name=prompt('给这个预设起个名字',(p.provider||'')+' '+p.model);if(!name||!name.trim())return;const all=jget(PRESET_KEY,{});const list=(all[kind]||[]).filter(x=>x.name!==name.trim());list.push({...p,name:name.trim().slice(0,30)});all[kind]=list.slice(-20);if(jset(PRESET_KEY,all)){s.textContent='已存为预设「'+name.trim()+'」。';renderPresets(kind)}}
 function renderPresets(kind){const f=kind==='text'?form:$('f-'+kind);const box=f.querySelector('.set-presets');box.replaceChildren();const list=(jget(PRESET_KEY,{})[kind])||[];if(!list.length)return;box.append(el('small','','我的预设（点名字套用，再点「保存」）'));
  list.forEach(p=>{const r=el('div','set-chip');const b=el('button','',p.name);b.type='button';b.onclick=()=>{if(kind==='text'){tBase.value=p.base;tKey.value=p.key||'';tModel.value=p.model;sel.value=p.provider||guess('text',p.base);st.textContent='已套用「'+p.name+'」，点「保存」生效。'}else{f.base.value=p.base;f.key.value=p.key||'';f.model.value=p.model;if(f.voice)f.voice.value=p.voice||'';f.provider.value=p.provider||guess(kind,p.base);f.querySelector('.set-status').textContent='已套用「'+p.name+'」，点「保存」生效。'}};
   const x=el('button','set-chip-x','×');x.type='button';x.setAttribute('aria-label','删除预设');x.onclick=()=>{if(!confirm('删除预设「'+p.name+'」？'))return;const all=jget(PRESET_KEY,{});all[kind]=(all[kind]||[]).filter(y=>y.name!==p.name);jset(PRESET_KEY,all);renderPresets(kind)};r.append(b,x);box.append(r)})}

 /* ---------- 备份：全量 localStorage + IndexedDB ---------- */
 const SECRET=/api-v1$|mcp-v1$|presets-v1$/;
 const API_SECRET_KEYS=new Set(['little-phone-api-v1','snowfall-sub-api-v1','snowfall-image-api-v1','snowfall-voice-api-v1']);
 function strip(k,v){try{const o=JSON.parse(v);if(API_SECRET_KEYS.has(k)){o.key='';if(k==='little-phone-api-v1')o.remember=false}if(/presets-v1$/.test(k))Object.values(o).forEach(l=>Array.isArray(l)&&l.forEach(x=>{if(x)x.key=''}));if(/mcp-v1$/.test(k))(o.servers||[]).forEach(x=>{x.token='';x.url=String(x.url||'').replace(/([?&](?:key|token|api[_-]?key|access_token)=)[^&]*/ig,'$1')});if(/music-v1$/.test(k))o.cookie='';if(k===LOG_KEY&&Array.isArray(o))o.forEach(item=>{if(item&&typeof item.text==='string')item.text=item.text.replace(/([?&](?:key|token|api[_-]?key|access_token)=)[^&\s]*/ig,'$1').replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+/ig,'$1[REDACTED]')});return JSON.stringify(o)}catch{throw new Error('敏感数据项 '+k+' 无法解析；为避免遗漏或意外泄露，已中止导出。')}}
 function preserveSecrets(k,v){const raw=localStorage.getItem(k);if(raw===null)return v;try{const o=JSON.parse(v),c=JSON.parse(raw);if(API_SECRET_KEYS.has(k)){if(c.key){o.key=c.key;if(k==='little-phone-api-v1')o.remember=c.remember}}else if(/presets-v1$/.test(k)){Object.values(o).forEach(list=>Array.isArray(list)&&list.forEach(x=>{const old=Object.values(c).flat().find(y=>y&&(y.id&&y.id===x.id||y.name&&y.name===x.name));if(old&&old.key)x.key=old.key}))}else if(/mcp-v1$/.test(k)){(o.servers||[]).forEach(x=>{const old=(c.servers||[]).find(y=>y&&(y.id&&y.id===x.id||y.name&&y.name===x.name));if(old){if(old.token)x.token=old.token;if(old.url&&/[?&](?:key|token|api[_-]?key|access_token)=/i.test(old.url))x.url=old.url}})}else if(/music-v1$/.test(k)&&c.cookie)o.cookie=c.cookie;return JSON.stringify(o)}catch{return raw}}
 const IDB_FALLBACK_DATABASES=['snowfall-calendar-photo-v1'];
 const IDB_TYPE='__snowfallBackupType';
 const bytesToBase64=bytes=>{let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary)};
 const base64ToBytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
 async function encodeBackupValue(value,seen=new WeakSet()){
  if(value===undefined)return {[IDB_TYPE]:'Undefined'};
  if(typeof value==='number'&&!Number.isFinite(value))return {[IDB_TYPE]:'Number',value:String(value)};
  if(typeof File!=='undefined'&&value instanceof File)return {[IDB_TYPE]:'File',name:value.name,lastModified:value.lastModified,mime:value.type,data:bytesToBase64(new Uint8Array(await value.arrayBuffer()))};
  if(value instanceof Blob)return {[IDB_TYPE]:'Blob',mime:value.type,data:bytesToBase64(new Uint8Array(await value.arrayBuffer()))};
  if(value instanceof Date)return {[IDB_TYPE]:'Date',value:value.toISOString()};
  if(value instanceof ArrayBuffer)return {[IDB_TYPE]:'ArrayBuffer',data:bytesToBase64(new Uint8Array(value))};
  if(value instanceof DataView)return {[IDB_TYPE]:'DataView',data:bytesToBase64(new Uint8Array(value.buffer,value.byteOffset,value.byteLength))};
  if(ArrayBuffer.isView(value))return {[IDB_TYPE]:'TypedArray',name:value.constructor.name,data:bytesToBase64(new Uint8Array(value.buffer,value.byteOffset,value.byteLength))};
  if(Array.isArray(value)){if(seen.has(value))throw new Error('IndexedDB 数据包含循环引用，当前无法安全备份。');seen.add(value);const out=[];for(const item of value)out.push(await encodeBackupValue(item,seen));seen.delete(value);return out}
  if(value instanceof Map){if(seen.has(value))throw new Error('IndexedDB 数据包含循环引用，当前无法安全备份。');seen.add(value);const entries=[];for(const [key,item] of value)entries.push([await encodeBackupValue(key,seen),await encodeBackupValue(item,seen)]);seen.delete(value);return {[IDB_TYPE]:'Map',entries}}
  if(value instanceof Set){if(seen.has(value))throw new Error('IndexedDB 数据包含循环引用，当前无法安全备份。');seen.add(value);const values=[];for(const item of value)values.push(await encodeBackupValue(item,seen));seen.delete(value);return {[IDB_TYPE]:'Set',values}}
  if(value&&typeof value==='object'){const proto=Object.getPrototypeOf(value);if(proto!==Object.prototype&&proto!==null)throw new Error('IndexedDB 数据包含暂不支持的类型 '+(value.constructor?.name||'Object')+'，已中止导出以避免漏备份。');if(seen.has(value))throw new Error('IndexedDB 数据包含循环引用，当前无法安全备份。');seen.add(value);const entries=[];for(const [key,item] of Object.entries(value))entries.push([key,await encodeBackupValue(item,seen)]);seen.delete(value);return Object.prototype.hasOwnProperty.call(value,IDB_TYPE)?{[IDB_TYPE]:'Object',entries}:Object.fromEntries(entries)}
  if(typeof value==='bigint')return {[IDB_TYPE]:'BigInt',value:String(value)};
  if(typeof value==='function'||typeof value==='symbol')throw new Error('IndexedDB 数据包含不支持的值，已中止导出以避免漏备份。');
  return value;
 }
 function decodeBackupValue(value){
  if(Array.isArray(value))return value.map(decodeBackupValue);
  if(value&&typeof value==='object'){
   if(value[IDB_TYPE]==='Undefined')return undefined;
   if(value[IDB_TYPE]==='Number')return value.value==='NaN'?NaN:value.value==='Infinity'?Infinity:-Infinity;
   if(value[IDB_TYPE]==='Map')return new Map((value.entries||[]).map(([key,item])=>[decodeBackupValue(key),decodeBackupValue(item)]));
   if(value[IDB_TYPE]==='Set')return new Set((value.values||[]).map(decodeBackupValue));
   if(value[IDB_TYPE]==='Object')return Object.fromEntries((value.entries||[]).map(([key,item])=>[key,decodeBackupValue(item)]));
   if(value[IDB_TYPE]==='File')return new File([base64ToBytes(value.data)],value.name||'backup-file',{type:value.mime||'',lastModified:value.lastModified||0});
   if(value[IDB_TYPE]==='Blob')return new Blob([base64ToBytes(value.data)],{type:value.mime||''});
   if(value[IDB_TYPE]==='Date')return new Date(value.value);
   if(value[IDB_TYPE]==='ArrayBuffer')return base64ToBytes(value.data).buffer;
   if(value[IDB_TYPE]==='DataView')return new DataView(base64ToBytes(value.data).buffer);
   if(value[IDB_TYPE]==='BigInt')return BigInt(value.value);
   if(value[IDB_TYPE]==='TypedArray'){const bytes=base64ToBytes(value.data),Ctor=window[value.name];if(typeof Ctor!=='function'||!Ctor.BYTES_PER_ELEMENT)throw new Error('不支持恢复的二进制类型：'+value.name);return new Ctor(bytes.buffer)}
   const out={};for(const [key,item] of Object.entries(value))out[key]=decodeBackupValue(item);return out;
  }
  return value;
 }
 const idbRequest=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('IndexedDB 请求失败'))});
 const idbDone=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('IndexedDB 事务中止'));tx.onerror=()=>reject(tx.error||new Error('IndexedDB 事务失败'))});
 async function listDatabaseNames(){if(indexedDB.databases){const list=await indexedDB.databases();return list.map(x=>x.name).filter(Boolean)}return IDB_FALLBACK_DATABASES.slice()}
 async function openDatabase(name,version){return idbRequest(version?indexedDB.open(name,version):indexedDB.open(name))}
 async function readDatabaseSnapshot(name){
  const db=await openDatabase(name);
  try{const snapshot={name:db.name,version:db.version,stores:[]};
   for(const storeName of Array.from(db.objectStoreNames)){
    const tx=db.transaction(storeName,'readonly'),done=idbDone(tx),store=tx.objectStore(storeName);
    const keys=await idbRequest(store.getAllKeys()),values=await idbRequest(store.getAll());
    snapshot.stores.push({name:storeName,keyPath:store.keyPath,autoIncrement:store.autoIncrement,indexes:Array.from(store.indexNames).map(indexName=>{const ix=store.index(indexName);return {name:indexName,keyPath:ix.keyPath,unique:ix.unique,multiEntry:ix.multiEntry}}),records:await Promise.all(values.map(async(value,i)=>({key:await encodeBackupValue(keys[i]),value:await encodeBackupValue(value)})))});
    await done;
   }
   return snapshot;
  }finally{db.close()}
 }
 async function exportIndexedDB(){const names=await listDatabaseNames(),out=[];for(const name of names)out.push(await readDatabaseSnapshot(name));return out}
 function validateDatabaseSnapshot(snapshot){
  if(!snapshot||typeof snapshot.name!=='string'||!snapshot.name||!Number.isInteger(snapshot.version)||snapshot.version<1||!Array.isArray(snapshot.stores))throw new Error('IndexedDB 备份结构无效。');
  const storeNames=new Set();for(const store of snapshot.stores){
   if(!store||typeof store.name!=='string'||!store.name||storeNames.has(store.name)||!Array.isArray(store.records)||!Array.isArray(store.indexes))throw new Error('IndexedDB 数据表结构无效：'+(store?.name||'未知'));
   storeNames.add(store.name);if(store.keyPath!==null&&typeof store.keyPath!=='string'&&!Array.isArray(store.keyPath))throw new Error('IndexedDB keyPath 无效：'+store.name);
   for(const index of store.indexes)if(!index||typeof index.name!=='string'||(typeof index.keyPath!=='string'&&!Array.isArray(index.keyPath)))throw new Error('IndexedDB 索引结构无效：'+store.name);
   for(const record of store.records){if(!record||!Object.prototype.hasOwnProperty.call(record,'key')||!Object.prototype.hasOwnProperty.call(record,'value'))throw new Error('IndexedDB 记录结构无效：'+store.name);decodeBackupValue(record.key);decodeBackupValue(record.value)}
  }
  return true;
 }
 async function restoreDatabase(snapshot){
  if(!snapshot||typeof snapshot.name!=='string'||!Array.isArray(snapshot.stores))throw new Error('IndexedDB 备份结构无效。');
  let db;
  try{db=await new Promise((resolve,reject)=>{const request=indexedDB.open(snapshot.name,snapshot.version||1);request.onupgradeneeded=()=>{const target=request.result;for(const item of snapshot.stores){if(target.objectStoreNames.contains(item.name))continue;const options={autoIncrement:!!item.autoIncrement};if(item.keyPath!==null)options.keyPath=item.keyPath;const store=target.createObjectStore(item.name,options);for(const ix of item.indexes||[])store.createIndex(ix.name,ix.keyPath,{unique:!!ix.unique,multiEntry:!!ix.multiEntry})}};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('IndexedDB 打开失败'))})}catch(error){throw new Error('无法打开数据库 '+snapshot.name+'：'+error.message)}
  const missing=snapshot.stores.filter(store=>!db.objectStoreNames.contains(store.name));
  if(missing.length){db.close();throw new Error('数据库 '+snapshot.name+' 缺少备份所需的数据表；为避免改写数据库版本，已中止恢复。')}
  try{const names=snapshot.stores.map(store=>store.name);if(names.length){const tx=db.transaction(names,'readwrite'),done=idbDone(tx);try{for(const storeSnapshot of snapshot.stores){const store=tx.objectStore(storeSnapshot.name);store.clear();for(const record of storeSnapshot.records||[]){const key=decodeBackupValue(record.key),value=decodeBackupValue(record.value);if(store.keyPath===null)store.put(value,key);else store.put(value)}}}catch(error){try{tx.abort()}catch{};try{await done}catch{};throw error}await done}}finally{db.close()}
 }
 async function rollbackDatabase(snapshot){
  let db=await openDatabase(snapshot.name);
  try{const names=snapshot.stores.map(store=>store.name).filter(name=>db.objectStoreNames.contains(name));if(names.length){const tx=db.transaction(names,'readwrite'),done=idbDone(tx);try{for(const storeSnapshot of snapshot.stores){if(!db.objectStoreNames.contains(storeSnapshot.name))continue;const store=tx.objectStore(storeSnapshot.name);store.clear();for(const record of storeSnapshot.records||[]){const key=decodeBackupValue(record.key),value=decodeBackupValue(record.value);if(store.keyPath===null)store.put(value,key);else store.put(value)}}}catch(error){try{tx.abort()}catch{};try{await done}catch{};throw error}await done}}finally{db.close()}
 }
 $('setExport').addEventListener('click',async()=>{const button=$('setExport');button.disabled=true;try{
  const inc=$('setIncKeys').checked,data=Object.create(null);for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);let v=localStorage.getItem(k);if(!inc&&(SECRET.test(k)||/music-v1$/.test(k)||k===LOG_KEY))v=strip(k,v);data[k]=v}
  const indexedDBData=await exportIndexedDB();
  const out={app:'雪落机',version:2,exportedAt:new Date().toISOString(),includesKeys:inc,data,indexedDB:indexedDBData};
  const blob=new Blob([JSON.stringify(out)],{type:'application/json'}),a=el('a');a.href=URL.createObjectURL(blob);const d=new Date();a.download='雪落机备份-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'.json';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
  $('setDataStatus').textContent='已导出 '+Object.keys(data).length+' 项本地数据、'+indexedDBData.length+' 个 IndexedDB 数据库，大小约 '+Math.ceil(blob.size/1024)+' KB。'+(inc?'备份包含密钥，请妥善保管。':'密钥已脱敏。');
 }catch(error){$('setDataStatus').textContent='导出失败：'+error.message;addLog('备份导出',error.message)}finally{button.disabled=false}});
 function validCommunicationsBackup(raw){
  try{
    const value=JSON.parse(raw);
    return !!value&&typeof value==='object'&&!Array.isArray(value)&&
      Array.isArray(value.contacts)&&value.contacts.length>0&&
      value.contacts.every(contact=>!!contact&&typeof contact==='object'&&!Array.isArray(contact)&&
        typeof contact.id==='string'&&typeof contact.name==='string'&&Array.isArray(contact.messages))&&
      !!value.profile;
  }catch{return false}
}
$('setImport').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{
  const j=JSON.parse(await f.text());if(!j||j.app!=='雪落机'||![1,2].includes(j.version)||!j.data||typeof j.data!=='object'||Array.isArray(j.data))throw new Error('这不是受支持的雪落机备份文件。');
  const keys=Object.keys(j.data);if(!keys.length&&!(j.version===2&&Array.isArray(j.indexedDB)&&j.indexedDB.length))throw new Error('备份里没有内容。');
  if(keys.some(k=>typeof j.data[k]!=='string'))throw new Error('备份数据格式无效；未修改本机数据。');
  if(keys.includes('little-phone-communications-v1')&&!validCommunicationsBackup(j.data['little-phone-communications-v1']))throw new Error('备份通讯数据结构无效；未修改本机数据。');
  if(j.version===2&&!Array.isArray(j.indexedDB))throw new Error('IndexedDB 备份格式无效。');
  const dbPayload=j.version===2?j.indexedDB:[],seenDBs=new Set();for(const snapshot of dbPayload){validateDatabaseSnapshot(snapshot);if(seenDBs.has(snapshot.name))throw new Error('备份中存在重复数据库：'+snapshot.name);seenDBs.add(snapshot.name)}
  const dbNames=await listDatabaseNames(),dbBefore=[];for(const name of dbPayload)if(dbNames.includes(name.name))dbBefore.push(await readDatabaseSnapshot(name.name));
  if(!confirm('导入将恢复 '+keys.length+' 项本地数据及 '+dbPayload.length+' 个 IndexedDB 数据库；备份中不存在的其他本机数据不会删除。确定吗？'))return;
  const updates=keys.map(k=>({key:k,value:!j.includesKeys&&(SECRET.test(k)||/music-v1$/.test(k))?preserveSecrets(k,j.data[k]):j.data[k]}));
  const before=new Map(keys.map(k=>[k,localStorage.getItem(k)])),written=[];let dbApplied=false;
  try{
   for(const item of updates){localStorage.setItem(item.key,item.value);written.push(item.key)}
   for(const snapshot of dbPayload)await restoreDatabase(snapshot);
   dbApplied=true;
  }catch(writeError){
   const rollbackFailed=[];for(let i=written.length-1;i>=0;i--){const key=written[i],previous=before.get(key);try{if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous)}catch{rollbackFailed.push('localStorage:'+key)}}
   for(const snapshot of dbBefore){try{await rollbackDatabase(snapshot)}catch{rollbackFailed.push('IndexedDB:'+snapshot.name)}}
   for(const snapshot of dbPayload){if(!dbNames.includes(snapshot.name)){try{await new Promise((resolve,reject)=>{const request=indexedDB.deleteDatabase(snapshot.name);request.onsuccess=resolve;request.onerror=()=>reject(request.error);request.onblocked=()=>reject(new Error('数据库删除被阻止'))})}catch{rollbackFailed.push('IndexedDB:'+snapshot.name)}}}
   if(rollbackFailed.length)throw new Error('导入中断；自动恢复失败：'+rollbackFailed.join('、')+'。请勿继续修改数据，先保留原备份。原始错误：'+writeError.message);
   throw new Error('导入中断，已恢复可回滚的数据。原始错误：'+writeError.message);
  }
  alert('导入完成，马上刷新。');location.reload();
 }catch(err){$('setDataStatus').textContent='导入失败：'+(err instanceof SyntaxError?'文件已损坏或不是 JSON。':err.message);addLog('导入',err.message)}});
 /* ---------- 报错日志 ---------- */
 function renderLog(){const box=$('setLogList');box.replaceChildren();const list=readLog().slice().reverse();$('setLogStatus').textContent=list.length?'共 '+list.length+' 条，最新的在上面。最多保留 200 条。':'还没有报错记录。';
  list.forEach(x=>{const d=el('div','set-log-item');d.append(el('small','',new Date(x.t).toLocaleString('zh-CN',{hour12:false})+' · '+x.kind),el('div','',x.text));box.append(d)})}
 $('setLogCopy').addEventListener('click',async()=>{const txt=readLog().map(x=>new Date(x.t).toLocaleString('zh-CN',{hour12:false})+' ['+x.kind+'] '+x.text).join('\n')||'（空）';try{await navigator.clipboard.writeText(txt);$('setLogStatus').textContent='已复制，可以直接粘贴发给我。'}catch{prompt('长按全选复制：',txt)}});
 $('setLogClear').addEventListener('click',()=>{if(!confirm('清空全部报错日志？'))return;localStorage.removeItem(LOG_KEY);renderLog()});

 // 原 apiStatus 失败也记一笔
 new MutationObserver(()=>{const t=st.textContent;if(/失败|未保存/.test(t))addLog('文字 API',t)}).observe(st,{childList:true,characterData:true,subtree:true});
 show('main');
}
if(document.readyState==='complete')build();else window.addEventListener('load',build);
})();
