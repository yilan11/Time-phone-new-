/* 雪落机 · 主题实时预览（嵌在桌面 / 通讯 / 相遇 每一页最开头）+ 从别的 App 进入主题后能返回
   预览就是 index.html?preview=desk|comm|enc：只显示对应的页面、不能点、不保存。改什么立刻显示，点保存才真正应用。 */
(function(){
const $=id=>document.getElementById(id);
const m=location.search.match(/[?&]preview=(desk|comm|enc)\b/);

if(m){
  const group=m[1];
  const show=()=>{try{if(typeof go==='function')go(group==='desk'?'home':group==='comm'?'chat':'encounter')}catch{}
    if(group==='comm'){const box=$('messages');if(box&&box.querySelectorAll('.bubble').length<2){box.replaceChildren();[['在吗？今天下雪了',0],['在呀，我也看到了，好想出去走走',1],['那我们一起去吧',0],['好！我去找围巾',1]].forEach(([t,mine])=>{const b=document.createElement('div');b.className='bubble'+(mine?'':' mine');b.textContent=t;const s=document.createElement('small');s.textContent='09:41';b.append(s);box.append(b)})}}};
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||!e.data||e.data.type!=='snow-theme-preview')return;
    const d=e.data;show();
    try{if(d.desk&&window.snowfallThemePreview)window.snowfallThemePreview(d.desk)}catch{}
    try{if(window.snowThemeParts)window.snowThemeParts.apply(group,d.parts||{})}catch{}
    document.documentElement.classList.toggle('no-statusbar',d.status===false);
  });
  const ready=()=>{show();try{parent.postMessage({type:'snow-theme-preview-ready',group},location.origin)}catch{}};
  if(document.readyState==='complete')setTimeout(ready,300);else window.addEventListener('load',()=>setTimeout(ready,300));
  return;
}

const PANES={desk:'themeDesktop',comm:'themeComm',enc:'themeEncounter'};
const frames={},timers={};
function deskDraft(){
  const mode=$('beautyBackgroundMode')?.value||'wallpaper',solid=$('beautyBg')?.value||'#dfe8f4';
  const wp=$('beautyWallpaperPreview');const wall=wp&&wp.getAttribute('src')&&/^data:image\//.test(wp.getAttribute('src'))?wp.getAttribute('src'):'';
  return {title:$('beautyTitle')?.value||'',subtitle:$('beautySubtitle')?.value||'',bg:mode==='solid'?solid:mode,solid,wallpaper:wall,icon:$('beautyIcon')?.value,size:$('beautySize')?.value,css:$('beautyGlobalCSS')?.value||''};
}
function push(g){
  const f=frames[g];if(!f||!f.contentWindow)return;
  let status=true;try{status=(JSON.parse(localStorage.getItem('snowfall-statusbar-v1'))||{show:true}).show!==false}catch{}
  const parts=window.snowThemeParts?window.snowThemeParts.draft(g):{};
  f.contentWindow.postMessage({type:'snow-theme-preview',desk:g==='desk'?deskDraft():null,parts,status},location.origin);
}
const schedule=g=>{clearTimeout(timers[g]);timers[g]=setTimeout(()=>push(g),250)};
function build(g){
  const pane=$(PANES[g]);if(!pane||frames[g])return;
  const box=document.createElement('div');box.className='theme-live';
  box.innerHTML='<div class="theme-live-phone"><iframe title="实时预览" tabindex="-1"></iframe></div><div class="theme-live-side"><b>实时预览</b><span>改了马上显示，点保存才会真正应用。</span><button type="button" class="theme-live-size">放大</button></div>';
  const h=pane.querySelector('h2');(h||pane.firstChild)?(h?h.after(box):pane.prepend(box)):pane.append(box);
  frames[g]=box.querySelector('iframe');frames[g].src='index.html?preview='+g;
  const btn=box.querySelector('.theme-live-size');btn.onclick=()=>{const big=box.classList.toggle('is-big');btn.textContent=big?'缩小':'放大'};
  pane.addEventListener('input',()=>schedule(g));pane.addEventListener('change',()=>schedule(g));
  if(g==='desk'){const wp=$('beautyWallpaperPreview');if(wp)new MutationObserver(()=>schedule(g)).observe(wp,{attributes:true,attributeFilter:['src']})}
}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.type==='snow-theme-preview-ready')push(e.data.group)});
function sync(){const screen=$('beauty');if(!screen||!screen.classList.contains('active'))return;for(const g in PANES){const p=$(PANES[g]);if(p&&!p.hidden){build(g);schedule(g)}}}
function watch(){const screen=$('beauty');if(!screen)return;const mo=new MutationObserver(sync);mo.observe(screen,{attributes:true,attributeFilter:['class']});for(const g in PANES){const p=$(PANES[g]);if(p)mo.observe(p,{attributes:true,attributeFilter:['hidden']})}sync()}

/* ---------- 从通讯等 App 进入主题：返回时回到原来的 App ---------- */
window.snowOpenTheme=(from,pane)=>{window.snowThemeReturn=from||null;if(typeof go==='function')go('beauty');
  const b=document.querySelector(`#beauty .theme-nav [aria-controls="${pane||'themeDesktop'}"]`);if(b)b.click()};
document.addEventListener('click',e=>{
  const back=e.target.closest('#beauty>header .back');if(!back||!window.snowThemeReturn)return;
  const label=back.getAttribute('aria-label')||'';if(label.includes('返回桌面')||label==='返回'){
    e.preventDefault();e.stopImmediatePropagation();const to=window.snowThemeReturn;window.snowThemeReturn=null;if(typeof go==='function')go(to)}
},true);
document.addEventListener('click',e=>{const t=e.target.closest('[data-go]');if(t&&!t.closest('#beauty')&&t.dataset.go!=='beauty')window.snowThemeReturn=null},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
