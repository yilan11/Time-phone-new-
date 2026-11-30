/* 雪落机 · CSS 预设
   每个 CSS 输入框下面加「存为预设」和「我的预设」：存当前内容、套用、改名、删除。
   套用只是填回输入框（预览会跟着变），还是要点保存才真正应用。数据：snowfall-css-presets-v1。 */
(function(){
const KEY='snowfall-css-presets-v1';
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
let storageReadable=true,warningNode=null;
function showWarning(){if(warningNode?.isConnected)return;warningNode=el('p','wb-tip','原始 CSS 预设数据无法读取，已暂停保存以保护旧数据。请先到「设置 → 备份导入与导出」导出备份，再修复或明确重置这份数据。');warningNode.dataset.cssStorageWarning='';warningNode.setAttribute('role','alert');(document.querySelector('.phone')||document.body).prepend(warningNode)}
const load=()=>{if(!storageReadable)return{};try{const raw=localStorage.getItem(KEY);if(raw===null)return{};const v=JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v)||Object.values(v).some(items=>!Array.isArray(items)||items.some(p=>!p||typeof p!=='object'||Array.isArray(p)||typeof p.name!=='string'||typeof p.css!=='string')))throw new Error('invalid CSS preset storage');return v}catch{storageReadable=false;showWarning();return{}}};
const store=v=>{if(!storageReadable){showWarning();return false}try{localStorage.setItem(KEY,JSON.stringify(v));return true}catch{alert('预设保存失败：存储空间不足。');return false}};
const KINDS=[
 ['#beautyGlobalCSS','desk-global','总 CSS'],
 ['#themeShapeCSS','app-shape','图标形态'],
 ['#themeIconCSS','app-icon','图标样式'],
 ['.widget-look-custom textarea','widget-css','小组件'],
 ['textarea[data-css-preset]',t=>t.dataset.cssPreset,t=>t.dataset.cssPresetName||'CSS']
];
function stamp(){const d=new Date();return `${d.getMonth()+1}.${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
function attach(t,kind,label){
  if(t.dataset.presetBound)return;t.dataset.presetBound='1';
  const bar=el('div','css-preset-bar'),saveB=el('button','css-preset-btn','存为预设'),listB=el('button','css-preset-btn','我的预设'),list=el('div','css-preset-list');
  saveB.type=listB.type='button';list.hidden=true;bar.append(saveB,listB);
  const anchor=t.closest('label')&&t.closest('label').contains(t)&&t.closest('label').parentElement?t.closest('label'):t;
  anchor.after(bar);bar.after(list);
  const count=()=>{const n=(load()[kind]||[]).length;listB.textContent=n?`我的预设 · ${n}`:'我的预设'};
  function render(){
    list.replaceChildren();const all=load(),items=all[kind]||[];
    if(!items.length){list.append(el('p','css-preset-empty','还没有预设。写好 CSS 后点「存为预设」。'));return}
    items.forEach((p,i)=>{const row=el('div','css-preset-item');const use=el('button','css-preset-name',p.name);use.type='button';use.title='套用到输入框';
      use.onclick=()=>{t.value=p.css;t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));list.hidden=true;flash(`已套用「${p.name}」，记得点保存。`)};
      const rn=el('button','css-preset-act','改名');rn.type='button';rn.onclick=()=>{const v=prompt('新名字',p.name);if(v&&v.trim()){const a=load();a[kind][i].name=v.trim().slice(0,30);store(a);render()}};
      const del=el('button','css-preset-act','删除');del.type='button';del.onclick=()=>{if(!confirm(`删除预设「${p.name}」？`))return;const a=load();a[kind].splice(i,1);store(a);render();count()};
      row.append(use,rn,del);list.append(row)});
  }
  function flash(msg){let n=bar.querySelector('.css-preset-msg');if(!n){n=el('span','css-preset-msg');bar.append(n)}n.textContent=msg;clearTimeout(n._t);n._t=setTimeout(()=>n.textContent='',3000)}
  saveB.onclick=()=>{const css=t.value.trim();if(!css){flash('输入框是空的');return}
    const all=load(),items=all[kind]||[];const def=`${label} ${items.length+1} · ${stamp()}`;
    const name=prompt('预设名字（不改就用默认名字）',def);if(name===null)return;
    items.push({name:(name.trim()||def).slice(0,30),css,at:Date.now()});all[kind]=items.slice(-50);if(store(all)){flash('已存为预设');count();if(!list.hidden)render()}};
  listB.onclick=()=>{list.hidden=!list.hidden;if(!list.hidden)render()};
  count();
}
function scan(root=document){
  for(const [sel,kind,label] of KINDS)root.querySelectorAll(sel).forEach(t=>{if(t.classList.contains('theme-prompt'))return;attach(t,typeof kind==='function'?kind(t):kind,typeof label==='function'?label(t):label)});
}
function start(){load();if(!storageReadable)showWarning();scan();let q=0;new MutationObserver(()=>{if(q)return;q=requestAnimationFrame(()=>{q=0;scan()})}).observe(document.body,{childList:true,subtree:true})}
if(/[?&]preview=(desk|comm|enc)\b/.test(location.search))return;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(start,50));else setTimeout(start,50);
})();
