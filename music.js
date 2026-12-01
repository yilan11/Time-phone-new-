/* 音乐：桌面小组件 + 音乐 App。通过你自己部署的网易云 API（NeteaseCloudMusicApiEnhanced/api-enhanced）取歌。
   只在本机保存：API 地址、登录 Cookie、播放队列。key：snowfall-music-v1 */
window.snowfallMusic=(()=>{
 'use strict';
 const KEY='snowfall-music-v1';
 const $=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
 const btn=(label,fn,cls='')=>{const b=$('button',cls);b.innerHTML=label;b.type='button';if(fn)b.addEventListener('click',fn);return b;};
 let st={api:'',cookie:'',user:null,queue:[],index:-1};
 let storageReadable=true,storageIssue='';
 function validTrack(t){
  return !!t&&typeof t==='object'&&!Array.isArray(t)&&Number.isFinite(+t.id)&&+t.id>0&&
   (t.name===undefined||typeof t.name==='string')&&(t.artist===undefined||typeof t.artist==='string')&&
   (t.cover===undefined||typeof t.cover==='string')&&(t.dt===undefined||Number.isFinite(+t.dt));
 }
 function validStored(v){
  return !!v&&typeof v==='object'&&!Array.isArray(v)&&
   (v.api===undefined||typeof v.api==='string')&&(v.cookie===undefined||typeof v.cookie==='string')&&
   (v.user===undefined||v.user===null||(typeof v.user==='object'&&!Array.isArray(v.user)&&
    (v.user.id===undefined||Number.isFinite(+v.user.id))&&(v.user.nickname===undefined||typeof v.user.nickname==='string')))&&
   (v.queue===undefined||(Array.isArray(v.queue)&&v.queue.length<=300&&v.queue.every(validTrack)))&&
   (v.index===undefined||(Number.isInteger(v.index)&&v.index>=-1&&v.index<(v.queue||[]).length));
 }
 try{
  const raw=localStorage.getItem(KEY);
  if(raw!==null){
   const parsed=JSON.parse(raw);
   if(!validStored(parsed)){storageReadable=false;storageIssue='音乐数据结构无法识别';}
   else{
    st={...st,...parsed,api:parsed.api||'',cookie:parsed.cookie||'',user:parsed.user||null,
     queue:parsed.queue||[],index:Number.isInteger(parsed.index)?parsed.index:((parsed.queue||[]).length?0:-1)};
   }
  }
 }catch{storageReadable=false;storageIssue='音乐数据无法解析';}
 function save(){
  if(!storageReadable){message='音乐数据读取异常，已暂停保存。请先导出备份，再明确重置音乐数据。';emit();return false;}
  try{localStorage.setItem(KEY,JSON.stringify(st));return true;}
  catch{message='音乐数据保存失败：浏览器存储不可用或空间不足。';emit();return false;}
 }
 const audio=new Audio();audio.preload='none';
 const listeners=new Set();
 let lyric=[],lyricLine='',loading=false,message='';
 function emit(){for(const fn of listeners)try{fn();}catch{}}
 const current=()=>st.queue[st.index]||null;
 const https=u=>typeof u==='string'?u.replace(/^http:\/\//,'https://'):'';
 const apiBase=()=>st.api.trim().replace(/\/+$/,'');

 async function call(path,params={}){
  const base=apiBase();if(!base)throw Error('还没有填写网易云 API 地址。');
  if(!/^https:\/\//.test(base)&&location.protocol==='https:')throw Error('API 地址需要以 https:// 开头。');
  const q=new URLSearchParams({...params,timestamp:Date.now()});
  if(st.cookie)q.set('cookie',st.cookie);
  let res;
  try{res=await fetch(`${base}${path}?${q}`,{credentials:'omit'});}
  catch{throw Error('连不上 API：检查地址是否正确、服务是否在运行。');}
  let data;try{data=await res.json();}catch{throw Error(`API 返回了无法读取的内容（${res.status}）。`);}
  if(data&&data.code&&![200,800,801,802,803].includes(data.code))throw Error(data.message||data.msg||`网易云返回错误 ${data.code}`);
  return data;
 }
 const toTrack=s=>({id:+s.id,name:s.name||'未知歌曲',artist:(s.ar||s.artists||[]).map(a=>a.name).join(' / ')||'未知歌手',cover:https((s.al||s.album||{}).picUrl||''),dt:s.dt||s.duration||0});

 function parseLrc(text){
  const out=[];
  for(const line of String(text||'').split('\n')){
   const words=line.replace(/\[[^\]]*\]/g,'').trim();
   for(const m of line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g))if(words)out.push([+m[1]*60+ +m[2],words]);
  }
  return out.sort((a,b)=>a[0]-b[0]);
 }
 let playRequestId=0;
 async function playAt(i){
  if(i<0||i>=st.queue.length)return;
  const requestId=++playRequestId;
  st.index=i;save();const t=current();loading=true;message='';lyric=[];lyricLine='';emit();
  try{
   const data=await call('/song/url/v1',{id:t.id,level:'standard'});
   if(requestId!==playRequestId||current()?.id!==t.id)return;
   const url=https(data?.data?.[0]?.url);
   if(!url)throw Error('这首歌暂时放不了（可能需要会员或没有版权）。');
   audio.src=url;await audio.play();
   if(requestId!==playRequestId||current()?.id!==t.id)return;
   call('/lyric',{id:t.id}).then(d=>{if(requestId===playRequestId&&current()?.id===t.id){lyric=parseLrc(d?.lrc?.lyric);emit();}}).catch(()=>{});
  }catch(err){if(requestId===playRequestId)message=err.message||'播放失败';}
  finally{if(requestId===playRequestId){loading=false;emit();updateSession();}}
 }
 function playList(tracks,start=0){st.queue=tracks.slice(0,300);save();playAt(start);}
 function toggle(){
  if(!current()){message=apiBase()?'先在音乐里选一首歌。':'先打开音乐 App 连接网易云。';emit();return;}
  if(!audio.src){playAt(st.index);return;}
  if(audio.paused)audio.play().catch(e=>{message=e.message;emit();});else audio.pause();
 }
 const next=()=>{if(st.queue.length)playAt((st.index+1)%st.queue.length);};
 const prev=()=>{if(audio.currentTime>4){audio.currentTime=0;return;}if(st.queue.length)playAt((st.index-1+st.queue.length)%st.queue.length);};
 audio.addEventListener('ended',next);
 for(const ev of ['play','pause','loadedmetadata'])audio.addEventListener(ev,emit);
 audio.addEventListener('error',()=>{if(audio.src){message='音频加载失败，换一首试试。';emit();}});
 audio.addEventListener('timeupdate',()=>{
  const t=audio.currentTime;let line='';for(const [s,w] of lyric){if(s>t+.2)break;line=w;}
  if(line!==lyricLine){lyricLine=line;emit();}
  tick();
 });
 function updateSession(){
  const t=current();if(!t||!('mediaSession' in navigator))return;
  try{navigator.mediaSession.metadata=new MediaMetadata({title:t.name,artist:t.artist,artwork:t.cover?[{src:t.cover,sizes:'512x512'}]:[]});
   navigator.mediaSession.setActionHandler('play',toggle);navigator.mediaSession.setActionHandler('pause',toggle);
   navigator.mediaSession.setActionHandler('nexttrack',next);navigator.mediaSession.setActionHandler('previoustrack',prev);}catch{}
 }
 const ticks=new Set();function tick(){for(const fn of ticks)fn();}
 const fmt=s=>{s=Math.max(0,Math.floor(s||0));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
 const icon={play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" class="fill"/></svg>',pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13"/></svg>',prev:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6v12M18 6.5v11l-8.5-5.5z"/></svg>',next:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 6v12M6 6.5v11l8.5-5.5z"/></svg>'};

 /* ── 桌面小组件 ── */
 function createWidget(){
  const node=$('div','snow-music snow-music-vinyl'),cover=$('div','snow-music-cover snow-vinyl'),disc=$('div','snow-vinyl-disc'),arm=$('span','snow-vinyl-arm'),img=$('img'),info=$('div','snow-music-info');
  const kicker=$('span','snow-widget-kicker','正在播放'),title=$('strong','snow-music-title'),artist=$('span','snow-music-artist'),line=$('span','snow-music-lyric');
  const bar=$('div','snow-music-bar'),fill=$('i');bar.append(fill);
  const ctrl=$('div','snow-music-ctrl'),bp=btn(icon.prev,e=>{e.stopPropagation();prev();}),bt=btn(icon.play,e=>{e.stopPropagation();toggle();},'is-main'),bn=btn(icon.next,e=>{e.stopPropagation();next();});
  for(const [b,a,l] of [[bp,'prev','上一首'],[bt,'toggle','播放或暂停'],[bn,'next','下一首']]){b.dataset.musicAction=a;b.setAttribute('aria-label',l);}
  img.alt='';img.draggable=false;arm.innerHTML='<svg viewBox="0 0 40 60" aria-hidden="true"><circle cx="30" cy="8" r="5"/><path d="M30 8 L30 34 Q30 44 21 50"/><rect x="15" y="47" width="9" height="6" rx="1.5" transform="rotate(35 19 50)"/></svg>';disc.append(img,$('i','snow-vinyl-hole'));cover.append(disc,arm);cover.dataset.musicOpen='';title.dataset.musicOpen='';
  cover.addEventListener('click',e=>{e.stopPropagation();if(typeof go==='function')go('app-music');});
  title.addEventListener('click',e=>{e.stopPropagation();if(typeof go==='function')go('app-music');});
  info.append(kicker,title,artist,line);ctrl.append(bp,bt,bn);node.append(cover,info,bar,ctrl);
  function draw(){
   const t=current();
   title.textContent=t?t.name:'还没有在放歌';artist.textContent=t?t.artist:(apiBase()?'打开音乐挑一首':'点封面连接网易云');
   line.textContent=!storageReadable?'音乐数据异常 · 已暂停保存':message||lyricLine||'';line.hidden=!line.textContent;
   kicker.textContent=loading?'加载中…':audio.paused?'音乐':'正在播放';
   const src=t?.cover?`${t.cover}?param=300y300`:'';if(img.getAttribute('src')!==src){if(src)img.src=src;else img.removeAttribute('src');}
   cover.classList.toggle('is-empty',!src);node.classList.toggle('is-playing',!audio.paused);
   bt.innerHTML=audio.paused?icon.play:icon.pause;
  }
  const progress=()=>{fill.style.width=audio.duration?`${audio.currentTime/audio.duration*100}%`:'0%';};
  listeners.add(draw);ticks.add(progress);draw();
  return {node,draw(){draw();progress();}};
 }

 /* ── 音乐 App ── */
 function mountApp(){
  if(document.getElementById('app-music'))return;
  const screen=$('section','screen');screen.id='app-music';
  screen.innerHTML='<header><button class="back" data-go="home" aria-label="返回桌面">‹</button><div><b>音乐</b><small class="music-who"></small></div><button type="button" class="header-action music-gear">连接</button></header>';
  const body=$('div','scroll music-body');screen.append(body);
  // 正在播放
  const now=$('section','music-now'),ncov=$('img','music-now-cover'),nt=$('strong','music-now-title'),na=$('span','music-now-artist'),nl=$('p','music-now-lyric');
  const range=$('input','music-range');range.type='range';range.min=0;range.max=1000;range.value=0;range.setAttribute('aria-label','播放进度');
  const times=$('div','music-times'),t1=$('span','','0:00'),t2=$('span','','0:00');times.append(t1,t2);
  const nc=$('div','music-now-ctrl'),np=btn(icon.prev,prev),nb=btn(icon.play,toggle,'is-main'),nn=btn(icon.next,next);nc.append(np,nb,nn);
  ncov.alt='';const ntext=$('div','music-now-text');ntext.append(nt,na);
  const nvin=$('div','music-vinyl');nvin.append(ncov,$('i','snow-vinyl-hole'));now.append(nvin,ntext,nl,range,times,nc);
  let seeking=false;
  range.addEventListener('input',()=>{seeking=true;t1.textContent=fmt(range.value/1000*(audio.duration||0));});
  range.addEventListener('change',()=>{if(audio.duration)audio.currentTime=range.value/1000*audio.duration;seeking=false;});
  ticks.add(()=>{if(!seeking&&audio.duration){range.value=Math.round(audio.currentTime/audio.duration*1000);t1.textContent=fmt(audio.currentTime);t2.textContent=fmt(audio.duration);}});
  // 标签
  const tabs=$('div','music-tabs'),panes={};const tabNames=[['search','搜索'],['daily','每日推荐'],['lists','我的歌单']];
  const status=$('p','music-status');status.setAttribute('role','status');
  for(const [k,label] of tabNames){const b=btn(label,()=>show(k));b.dataset.tab=k;tabs.append(b);panes[k]=$('div','music-pane');panes[k].hidden=true;}
  // 搜索
  const sform=$('form','music-search'),sin=$('input');sin.type='search';sin.placeholder='搜歌名、歌手';sin.enterKeyHint='search';
  const sbtn=$('button','','搜索');sbtn.type='submit';sform.append(sin,sbtn);const slist=$('ol','music-list');panes.search.append(sform,slist);
  sform.addEventListener('submit',async e=>{e.preventDefault();const kw=sin.value.trim();if(!kw)return;sin.blur();
   await load(slist,async()=>((await call('/cloudsearch',{keywords:kw,limit:30}))?.result?.songs||[]).map(toTrack));});
  // 每日推荐
  const dlist=$('ol','music-list');panes.daily.append(dlist);
  // 歌单
  const lwrap=$('div','music-lists'),ltracks=$('ol','music-list'),lback=btn('‹ 全部歌单',()=>{ltracks.hidden=true;lback.hidden=true;lwrap.hidden=false;},'music-link');
  ltracks.hidden=true;lback.hidden=true;panes.lists.append(lback,lwrap,ltracks);
  // 设置
  const setup=$('section','music-setup');setup.hidden=true;
  body.append(now,status,tabs,...Object.values(panes),setup);
  document.querySelector('.phone')?.append(screen)||document.body.append(screen);
  screen.querySelector('[data-go=home]').addEventListener('click',()=>{if(typeof go==='function')go('home');});

  function setStatus(t){const value=!storageReadable?'音乐数据读取异常，已暂停所有写入。请先导出备份，再使用下方「明确重置音乐数据」恢复使用。':t;status.textContent=value||'';status.hidden=!value;}
  function renderList(list,tracks){
   list.replaceChildren();
   if(!tracks.length){list.append($('li','music-empty','没有找到歌曲'));return;}
   tracks.forEach((t,i)=>{
    const li=$('li'),b=$('button','music-row'),img=$('img');b.type='button';img.alt='';img.loading='lazy';
    if(t.cover)img.src=`${t.cover}?param=96y96`;
    const tx=$('span','music-row-text');tx.append($('strong','',t.name),$('small','',t.artist));
    b.append(img,tx,$('span','music-row-time',t.dt?fmt(t.dt/1000):''));
    b.addEventListener('click',()=>playList(tracks,i));li.append(b);list.append(li);
   });
  }
  async function load(list,get){
   setStatus('加载中…');list.replaceChildren();
   try{renderList(list,await get());setStatus('');}catch(err){setStatus(err.message);}
  }
  let tab='search';
  function show(k){
   tab=k;setup.hidden=true;
   for(const b of tabs.children)b.classList.toggle('is-on',b.dataset.tab===k);
   for(const [name,p] of Object.entries(panes))p.hidden=name!==k;
   if(!apiBase()){openSetup();return;}
   if(k==='daily'&&!dlist.childElementCount){if(!st.cookie){setStatus('每日推荐需要先登录网易云账号。');return;}load(dlist,async()=>((await call('/recommend/songs'))?.data?.dailySongs||[]).map(toTrack));}
   if(k==='lists'&&!lwrap.childElementCount)loadLists();
   if(k==='search')setStatus('');
  }
  async function loadLists(){
   if(!st.user?.id){setStatus('我的歌单需要先登录网易云账号。');return;}
   setStatus('加载中…');
   try{
    const pl=(await call('/user/playlist',{uid:st.user.id,limit:50}))?.playlist||[];
    lwrap.replaceChildren();
    for(const p of pl){
     const b=$('button','music-pl'),img=$('img');b.type='button';img.alt='';img.loading='lazy';img.src=`${https(p.coverImgUrl)}?param=120y120`;
     const tx=$('span','music-row-text');tx.append($('strong','',p.name),$('small','',`${p.trackCount} 首`));b.append(img,tx);
     b.addEventListener('click',()=>{lwrap.hidden=true;lback.hidden=false;ltracks.hidden=false;load(ltracks,async()=>((await call('/playlist/track/all',{id:p.id,limit:200}))?.songs||[]).map(toTrack));});
     lwrap.append(b);
    }
    setStatus(pl.length?'':'还没有歌单。');
   }catch(err){setStatus(err.message);}
  }
  // 连接设置：API 地址 + 登录
  let qrTimer=0;
  function openSetup(){
   clearInterval(qrTimer);setStatus('');setup.hidden=false;for(const p of Object.values(panes))p.hidden=true;
   setup.replaceChildren();
   const h=$('h3','','连接网易云');
   if(!storageReadable){
    const warning=$('p','music-status','音乐数据读取异常，已暂停所有写入。请先在「设置 → 备份导入与导出」导出备份；确认不需要恢复原数据后，才可明确重置。');
    const reset=btn('明确重置音乐数据',()=>{
     if(!confirm('这会删除本机保存的音乐 API 地址、登录 Cookie 和播放队列，且不可撤销。建议先导出备份。确定重置吗？'))return;
     try{localStorage.removeItem(KEY);storageReadable=true;storageIssue='';st={api:'',cookie:'',user:null,queue:[],index:-1};message='音乐数据已明确重置。';openSetup();emit();refreshWho();}
     catch{warning.textContent='重置失败：浏览器未能删除音乐数据。';}
    },'widget-primary');
    setup.append(h,warning,reset);return;
   }
   const tip=$('p','music-tip','先把 api-enhanced 部署成你自己的服务（例如 fork 后在 Vercel 一键部署），再把得到的 https 地址填在这里。');
   const af=$('form','music-field'),ai=$('input');ai.type='url';ai.placeholder='https://你的服务.vercel.app';ai.value=st.api;ai.autocomplete='off';
   const as=$('button','widget-primary','保存地址');as.type='submit';af.append(ai,as);
   const out=$('p','music-status');out.setAttribute('role','status');
   af.addEventListener('submit',async e=>{e.preventDefault();st.api=ai.value.trim();save();out.textContent='正在测试…';
    try{await call('/search/hot');out.textContent='连接成功 ✓';emit();refreshWho();}catch(err){out.textContent=err.message;}});
   setup.append(h,tip,af,out);
   const login=$('div','music-login');
   if(st.cookie){
    login.append($('p','',`已登录：${st.user?.nickname||'网易云账号'}`),btn('退出登录',()=>{st.cookie='';st.user=null;save();refreshWho();openSetup();}));
   }else{
    login.append($('h3','','登录（可选）'),$('p','music-tip','不登录也能搜歌、听歌。登录后可以听会员歌、看每日推荐和自己的歌单。'));
    // 手机验证码
    const pf=$('form','music-field'),pi=$('input'),ci=$('input'),send=btn('发验证码',async()=>{lo.textContent='发送中…';try{await call('/captcha/sent',{phone:pi.value.trim()});lo.textContent='验证码已发送';}catch(err){lo.textContent=err.message;}});
    pi.type='tel';pi.placeholder='手机号';ci.inputMode='numeric';ci.placeholder='验证码';
    const go2=$('button','widget-primary','登录');go2.type='submit';pf.append(pi,send,ci,go2);
    const lo=$('p','music-status');
    pf.addEventListener('submit',async e=>{e.preventDefault();lo.textContent='登录中…';
     try{const d=await call('/login/cellphone',{phone:pi.value.trim(),captcha:ci.value.trim()});await finishLogin(d.cookie);lo.textContent='';}catch(err){lo.textContent=err.message;}});
    // 二维码
    const qb=btn('生成登录二维码',startQr,'widget-primary music-qr-btn'),qbox=$('div','music-qr');
    const qtip=$('p','music-tip','截图或保存二维码 → 打开网易云 App「扫一扫」→ 从相册选这张图 → 在网易云里点确认，再回到这里。');
    async function startQr(){
     clearInterval(qrTimer);qbox.replaceChildren($('p','music-status','生成二维码…'));
     try{
      const key=(await call('/login/qr/key'))?.data?.unikey;
      const qr=(await call('/login/qr/create',{key,qrimg:true}))?.data;
      const img=$('img');img.src=qr.qrimg;img.alt='网易云登录二维码';const s=$('p','music-status','等待扫码…');
      const dl=$('a','music-link','保存二维码图片');dl.href=qr.qrimg;dl.download='网易云登录二维码.png';
      qbox.replaceChildren(img,dl,s);
      let busy=false;
      const check=async()=>{
       if(busy||!img.isConnected){if(!img.isConnected)stopQr();return;}busy=true;
       try{const d=await call('/login/qr/check',{key});
        if(d.code===800){stopQr();s.textContent='二维码过期了，再点一次生成。';}
        else if(d.code===802)s.textContent='已扫码，请在网易云里点确认';
        else if(d.code===803){stopQr();await finishLogin(d.cookie);}
       }catch{}finally{busy=false;}
      };
      // 从网易云切回来时立刻查一次（后台时浏览器会放慢计时器）
      const onBack=()=>{if(!document.hidden)check();};
      function stopQr(){clearInterval(qrTimer);document.removeEventListener('visibilitychange',onBack);}
      document.addEventListener('visibilitychange',onBack);
      qrTimer=setInterval(check,2500);
     }catch(err){qbox.replaceChildren($('p','music-status',err.message));}
    }
    const more=$('details','music-more'),sum=$('summary','','用手机验证码登录');more.append(sum,pf,lo);
    login.append(qtip,qb,qbox,more);
   }
   setup.append(login);
  }
  async function finishLogin(cookie){
   if(!cookie)throw Error('登录没有返回 Cookie，请再试一次。');
   st.cookie=cookie;save();
   try{const d=await call('/user/account');const p=d?.profile;if(p)st.user={id:p.userId,nickname:p.nickname};}catch{}
   save();refreshWho();dlist.replaceChildren();lwrap.replaceChildren();openSetup();
  }
  function refreshWho(){screen.querySelector('.music-who').textContent=st.cookie?(st.user?.nickname||'已登录'):apiBase()?'未登录 · 可搜索试听':'未连接';}
  screen.querySelector('.music-gear').addEventListener('click',()=>setup.hidden?openSetup():show(tab));
  function drawNow(){
   const t=current();nt.textContent=t?t.name:'还没有在放歌';na.textContent=t?t.artist:'在下面搜一首吧';
   nl.textContent=message||lyricLine||(loading?'加载中…':'');
   const src=t?.cover?`${t.cover}?param=400y400`:'';if(ncov.getAttribute('src')!==src){if(src)ncov.src=src;else ncov.removeAttribute('src');}
   ncov.classList.toggle('is-empty',!src);nb.innerHTML=audio.paused?icon.play:icon.pause;now.classList.toggle('is-playing',!audio.paused);
  }
  listeners.add(drawNow);drawNow();refreshWho();show('search');
 }

 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountApp);else mountApp();
 return {createWidget,toggle,next,prev,playList,get state(){return {...st,queue:st.queue.slice()};},get storageReadable(){return storageReadable;},get storageIssue(){return storageIssue;}};
})();
