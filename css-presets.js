/* 雪落机 · CSS 预设
   每个 CSS 输入框下面加「存为预设」和「我的预设」。
   数据：snowfall-css-presets-v1。损坏数据只读保留，明确重置前不允许覆盖。 */
(function(){
'use strict';
const KEY='snowfall-css-presets-v1';
let storageReadable=true,storageIssue='';
function validStore(v){
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  return Object.values(v).every(items=>Array.isArray(items)&&items.length<=50&&items.every(p=>
    !!p&&typeof p==='object'&&!Array.isArray(p)&&typeof p.name==='string'&&p.name.length<=30&&
    typeof p.css==='string'&&(p.at===undefined||Number.isFinite(p.at))
  ));
}
const load=()=>{
  if(!storageReadable)return {};
  try{
    const raw=localStorage.getItem(KEY);
    if(raw===null)return {};
    const value=JSON.parse(raw);
    if(!validStore(value)){storageReadable=false;storageIssue='CSS 预设数据结构无法识别';return {};}
    return value;
  }catch{storageReadable=false;storageIssue='CSS 预设数据无法解析';return {};}
};
const store=v=>{
  if(!storageReadable)return false;
  if(!validStore(v)){storageReadable=false;storageIssue='CSS 预设数据结构无法识别';return false;}
  try{localStorage.setItem(KEY,JSON.stringify(v));return true}
  catch{alert('预设保存失败：浏览器存储空间不足或不可用。');return false}
};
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
  const bar=el('div','css-preset-bar'),saveB=el('button','css-preset-btn','存为预设'),listB=el('button','css-preset-btn','我的预设'),resetB=el('button','css-preset-btn css-preset-reset','明确重置预设数据'),warning=el('p','css-preset-warning'),list=el('div','css-preset-list');
  saveB.type=listB.type=resetB.type='button';list.hidden=true;resetB.hidden=true;warning.hidden=true;bar.append(saveB,listB,resetB);
  const anchor=t.closest('label')&&t.closest('label').contains(t)&&t.closest('label').parentElement?t.closest('label'):t;
  anchor.after(bar);bar.after(warning,list);
  const count=()=>{const n=(load()[kind]||[]).length;listB.textContent=n?`我的预设 · ${n}`:'我的预设';guard();};
  function guard(){
    const blocked=!storageReadable;
    saveB.disabled=listB.disabled=blocked;resetB.hidden=!blocked;
    warning.hidden=!blocked;
    if(blocked)warning.textContent='CSS 预设数据读取异常，已暂停保存、改名和删除。请先到「设置 → 备份导入与导出」导出备份；确认不需要恢复原数据后，可明确重置。';
  }
  resetB.onclick=()=>{
    if(!confirm('这会删除本机全部 CSS 预设，且不可撤销。建议先导出备份。确定重置吗？'))return;
    try{localStorage.removeItem(KEY);storageReadable=true;storageIssue='';list.replaceChildren();list.hidden=true;warning.hidden=true;resetB.hidden=true;saveB.disabled=listB.disabled=false;count();}
    catch{warning.textContent='重置失败：浏览器未能删除 CSS 预设数据。';}
  };
  function render(){
    list.replaceChildren();const all=load(),items=all[kind]||[];
    if(!storageReadable){guard();return;}
    if(!items.length){list.append(el('p','css-preset-empty','还没有预设。写好 CSS 后点「存为预设」。'));return}
    items.forEach((p,i)=>{const row=el('div','css-preset-item');const use=el('button','css-preset-name',p.name);use.type='button';use.title='套用到输入框';
      use.onclick=()=>{t.value=p.css;t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));list.hidden=true;flash(`已套用「${p.name}」，记得点保存。`)};
      const rn=el('button','css-preset-act','改名');rn.type='button';rn.onclick=()=>{const v=prompt('新名字',p.name);if(v&&v.trim()){const a=load();if(!storageReadable){guard();return}a[kind][i].name=v.trim().slice(0,30);if(store(a)){render();count()}}};
      const del=el('button','css-preset-act','删除');del.type='button';del.onclick=()=>{if(!confirm(`删除预设「${p.name}」？`))return;const a=load();if(!storageReadable){guard();return}a[kind].splice(i,1);if(store(a)){render();count()}};
      row.append(use,rn,del);list.append(row)});
  }
  function flash(msg){let n=bar.querySelector('.css-preset-msg');if(!n){n=el('span','css-preset-msg');bar.append(n)}n.textContent=msg;clearTimeout(n._t);n._t=setTimeout(()=>n.textContent='',3000)}
  saveB.onclick=()=>{const css=t.value.trim();if(!css){flash('输入框是空的');return}
    const all=load();if(!storageReadable){guard();return}const items=all[kind]||[];const def=`${label} ${items.length+1} · ${stamp()}`;
    const name=prompt('预设名字（不改就用默认名字）',def);if(name===null)return;
    items.push({name:(name.trim()||def).slice(0,30),css,at:Date.now()});all[kind]=items.slice(-50);if(store(all)){flash('已存为预设');count();if(!list.hidden)render()}else guard()};
  listB.onclick=()=>{if(!storageReadable){guard();return}list.hidden=!list.hidden;if(!list.hidden)render()};
  count();guard();
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function scan(root=document){
  for(const [sel,kind,label] of KINDS)root.querySelectorAll(sel).forEach(t=>{if(t.classList.contains('theme-prompt'))return;const k=typeof kind==='function'?kind(t):kind;if(typeof k==='string'&&k)attach(t,k,typeof label==='function'?label(t):label)});
}
function start(){scan();let q=0;new MutationObserver(()=>{if(q)return;q=requestAnimationFrame(()=>{q=0;scan()})}).observe(document.body,{childList:true,subtree:true})}
if(/[?&]preview=(desk|comm|enc)\\b/.test(location.search))return;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(start,50));else setTimeout(start,50);
})();
