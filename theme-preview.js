/* 雪落机 · 主题实时预览 + 从别的 App 进入主题后能返回
   桌面美化：右下角一个小手机，里面是真的桌面，改什么立刻显示，点「保存」才真正应用。
   预览页面就是 index.html?preview=desk，只显示桌面、不能点、不保存任何东西。 */
(function(){
const $=id=>document.getElementById(id);
const isPreview=/[?&]preview=desk\b/.test(location.search);

if(isPreview){
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||!e.data||e.data.type!=='snow-desk-preview')return;
    const d=e.data;
    try{if(typeof go==='function')go('home')}catch{}
    try{window.snowfallThemePreview&&window.snowfallThemePreview(d.desk)}catch{}
    try{window.snowDesktopParts&&window.snowDesktopParts.apply(d.parts||{})}catch{}
    document.documentElement.classList.toggle('no-statusbar',d.status===false);
  });
  const ready=()=>{try{parent.postMessage({type:'snow-desk-preview-ready'},location.origin)}catch{}};
  if(document.readyState==='complete')setTimeout(ready,300);else window.addEventListener('load',()=>setTimeout(ready,300));
  return;
}

/* ---------- 主页面：主题里的预览窗 ---------- */
let frame=null,box=null,timer=0,big=false;
function draft(){
  const mode=$('beautyBackgroundMode')?.value||'wallpaper',solid=$('beautyBg')?.value||'#dfe8f4';
  const wp=$('beautyWallpaperPreview');const wall=wp&&wp.getAttribute('src')&&/^data:image\//.test(wp.getAttribute('src'))?wp.getAttribute('src'):'';
  return {title:$('beautyTitle')?.value||'',subtitle:$('beautySubtitle')?.value||'',bg:mode==='solid'?solid:mode,solid,wallpaper:wall,icon:$('beautyIcon')?.value,size:$('beautySize')?.value,css:$('beautyGlobalCSS')?.value||''};
}
function push(){
  if(!frame||!frame.contentWindow)return;
  let status=true;try{status=(JSON.parse(localStorage.getItem('snowfall-statusbar-v1'))||{show:true}).show!==false}catch{}
  frame.contentWindow.postMessage({type:'snow-desk-preview',desk:draft(),parts:window.snowDesktopParts?window.snowDesktopParts.draft():{},status},location.origin);
}
function schedule(){clearTimeout(timer);timer=setTimeout(push,250)}
function build(){
  const pane=$('themeDesktop'),screen=$('beauty');if(!pane||!screen||box)return;
  box=document.createElement('div');box.className='theme-live';box.innerHTML='<div class="theme-live-label">实时预览 · 保存后才应用</div><div class="theme-live-phone"><iframe title="桌面实时预览" tabindex="-1" loading="lazy"></iframe></div><button type="button" class="theme-live-size">放大</button>';
  screen.append(box);frame=box.querySelector('iframe');
  box.querySelector('.theme-live-size').onclick=()=>{big=!big;box.classList.toggle('is-big',big);box.querySelector('.theme-live-size').textContent=big?'缩小':'放大'};
  pane.addEventListener('input',schedule);pane.addEventListener('change',schedule);
  // 壁纸图片是异步读进来的，盯着预览图变化
  const wp=$('beautyWallpaperPreview');if(wp)new MutationObserver(schedule).observe(wp,{attributes:true,attributeFilter:['src']});
  // 「AI 分类」等程序填值不会触发 input，定时补一次
  setInterval(()=>{if(!box.hidden&&screen.classList.contains('active'))push()},3000);
  window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.type==='snow-desk-preview-ready')push()});
}
function sync(){
  const pane=$('themeDesktop'),screen=$('beauty');if(!pane||!screen)return;
  const show=screen.classList.contains('active')&&!pane.hidden;
  if(show&&!box)build();
  if(!box)return;
  box.hidden=!show;
  if(show&&!frame.getAttribute('src'))frame.src='index.html?preview=desk';
  if(show)schedule();
}
function watch(){
  const screen=$('beauty'),pane=$('themeDesktop');if(!screen||!pane)return;
  const mo=new MutationObserver(sync);mo.observe(screen,{attributes:true,attributeFilter:['class']});mo.observe(pane,{attributes:true,attributeFilter:['hidden']});sync();
}

/* ---------- 从通讯等 App 进入主题：返回时回到原来的 App ---------- */
window.snowOpenTheme=(from,tab)=>{window.snowThemeReturn=from||null;if(typeof go==='function')go('beauty');
  if(tab){const b=document.querySelector(`#beauty .theme-nav [aria-controls="${tab}"]`);if(b)b.click()}};
document.addEventListener('click',e=>{
  const back=e.target.closest('#beauty>header .back');if(!back||!window.snowThemeReturn)return;
  if((back.getAttribute('aria-label')||'').includes('返回桌面')||back.getAttribute('aria-label')==='返回'){
    e.preventDefault();e.stopImmediatePropagation();const to=window.snowThemeReturn;window.snowThemeReturn=null;if(typeof go==='function')go(to)}
},true);
document.addEventListener('click',e=>{const t=e.target.closest('[data-go]');if(t&&!t.closest('#beauty')&&t.dataset.go!=='beauty')window.snowThemeReturn=null},true);

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
