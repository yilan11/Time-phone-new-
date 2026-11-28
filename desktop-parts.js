/* 雪落机 · 桌面分区 CSS
   主题 → 桌面美化 → 全局主题 CSS 下面：列出桌面上能单独美化的部分，每部分一个 CSS 框（只写「属性: 值;」）。
   「AI 分类」把总 CSS 框里混在一起的内容拆到各个分区（默认用副文字 API，没填用主文字 API）。
   数据：snowfall-desktop-parts-v1。 */
(function(){
const KEY='snowfall-desktop-parts-v1';
const $=id=>document.getElementById(id);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const PARTS=[
 {id:'status',name:'状态栏',sel:'.phone>.status',tip:'最上面一行的时间和信号。例：color: #6b5b7b; font-size: 12px; letter-spacing: 1px;'},
 {id:'clock',name:'桌面时钟',sel:'#home .home-top',tip:'大时钟和日期。例：color: #3e3655; text-shadow: 0 2px 8px rgba(0,0,0,.08);'},
 {id:'card',name:'标题卡片',sel:'#home .widget',tip:'写着桌面标题和小字的卡片。例：background: rgba(255,255,255,.6); border-radius: 22px;'},
 {id:'icons',name:'App 图标底板',sel:'#home .desktop-app>span:first-child',tip:'所有 App 图标的方块。单独设置过的 App 图标优先。例：border-radius: 16px; box-shadow: 0 4px 12px rgba(0,0,0,.08);'},
 {id:'labels',name:'App 名字',sel:'#home .desktop-app',tip:'图标下面的文字。例：color: #5c5470; font-size: 11px;'},
 {id:'dock',name:'底栏',sel:'#home .desktop-dock',tip:'最下面固定的那一排。例：background: rgba(255,255,255,.5); border-radius: 26px;'},
 {id:'dots',name:'页码点',sel:'#home .desktop-pages',tip:'翻页的小圆点。例：color: #8fb5d2; opacity: .8;'}
];
const PROPS=new Set(['background','background-color','background-image','background-size','background-position','background-repeat','color','border','border-color','border-width','border-style','border-radius','box-shadow','text-shadow','font-size','font-weight','font-family','font-style','letter-spacing','line-height','opacity','padding','backdrop-filter','-webkit-backdrop-filter','text-align']);
const FUNCS=new Set(['rgb','rgba','hsl','hsla','linear-gradient','radial-gradient','repeating-linear-gradient','repeating-radial-gradient','conic-gradient','blur','saturate','brightness','contrast']);
const MAX=2000;
function parse(src){
  src=String(src||'');if(src.length>MAX)throw Error(`最多 ${MAX} 个字符`);
  const css=src.replace(/\/\*[\s\S]*?\*\//g,'');
  if(!/^[\w\s:#.,%();+\/'"-]*$/.test(css)||css.includes('/*'))throw Error('只写「属性: 值;」，不要大括号、选择器、链接或脚本');
  const out=[];
  for(const part of css.split(';')){if(!part.trim())continue;const i=part.indexOf(':');const prop=part.slice(0,i).trim().toLowerCase(),val=part.slice(i+1).trim();
    if(i<0||!val)throw Error('请用「属性: 值;」格式');
    if(!PROPS.has(prop))throw Error(`不支持「${prop}」`);
    if([...val.matchAll(/([\w-]+)\s*\(/g)].some(m=>!FUNCS.has(m[1].toLowerCase()))||/url\s*\(|var\s*\(/i.test(val)||(window.CSS&&CSS.supports&&!CSS.supports(prop,val)))throw Error(`「${prop}」的值不受支持`);
    out.push([prop,val])}
  return out;
}
let data={};try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&typeof v==='object')data=v}catch{}
function apply(use){
  const src=use||data;let st=$('snowDesktopParts');if(!st){st=el('style');st.id='snowDesktopParts';document.head.append(st)}
  const W='html:root:root:root body ',TEXT=/^(color|font-|letter-spacing|line-height|text-)/;
  let text='';for(const p of PARTS){let rules=[];try{rules=parse(src[p.id]||'')}catch{rules=[]}if(!rules.length)continue;
    const box=rules.filter(([k])=>!TEXT.test(k)),txt=rules.filter(([k])=>TEXT.test(k));const S=W+p.sel;
    if(box.length)text+=`${S}{${box.map(([k,v])=>k+':'+v).join(';')}}\n`;
    if(txt.length)text+=`${S}${p.id==='labels'?'':','+S+' *'}{${txt.map(([k,v])=>k+':'+v).join(';')}}\n`}
  st.textContent=text;
}
apply();

function build(){
  const g=$('beautyGlobalCSS');if(!g||$('deskParts'))return;
  g.maxLength=8000;
  const details=g.closest('details');
  const box=el('div','desk-parts');box.id='deskParts';
  box.append(el('p','theme-note','上面是总 CSS 框：只放配色变量。如果你粘进去的是一大段混在一起的 CSS（比如 AI 给的整套），点「AI 分类」，会自动拆到下面各个分区。'));
  const split=el('button','secondary desk-split','AI 分类：把总 CSS 拆到各分区');split.type='button';box.append(split);
  box.append(el('h4','desk-parts-h','分区 CSS · 桌面上可以单独美化的部分'));
  PARTS.forEach(p=>{const l=el('label','desk-part');l.append(el('span','desk-part-name',p.name));const t=el('textarea');t.id='deskPart-'+p.id;t.rows=2;t.maxLength=MAX;t.spellcheck=false;t.placeholder=p.tip.replace(/^.*例：/,'');t.value=data[p.id]||'';l.append(t,el('small','desk-part-tip',p.tip.split('例：')[0]));box.append(l)});
  const row=el('div','desk-parts-actions');const sv=el('button','','保存分区 CSS');sv.type='button';const clr=el('button','secondary','清空分区');clr.type='button';row.append(sv,clr);box.append(row);
  const st=el('p','theme-note desk-status');st.setAttribute('role','status');box.append(st);
  (details||g.closest('label')).after(box);
  function collect(){const next={},bad=[];PARTS.forEach(p=>{const t=$('deskPart-'+p.id);const v=t.value.trim();try{parse(v);t.removeAttribute('aria-invalid');if(v)next[p.id]=v}catch(e){bad.push(p.name+'：'+e.message);t.setAttribute('aria-invalid','true')}});return {next,bad}}
  function saveParts(quiet){const {next,bad}=collect();if(bad.length){st.textContent='没保存，'+bad.join('；');return false}data=next;try{localStorage.setItem(KEY,JSON.stringify(data))}catch{st.textContent='保存失败：存储空间不足';return false}apply();if(!quiet)st.textContent='分区 CSS 已保存，回桌面就能看到。';return true}
  sv.onclick=()=>saveParts(false);
  clr.onclick=()=>{if(!confirm('清空所有分区 CSS？'))return;PARTS.forEach(p=>$('deskPart-'+p.id).value='');saveParts(false)};
  const form=g.closest('form');if(form)form.addEventListener('submit',()=>{saveParts(true)});
  split.onclick=async()=>{
    const src=g.value.trim();if(!src){st.textContent='总 CSS 框是空的。先把 CSS 粘进去。';return}
    const c=window.snowSubApi?window.snowSubApi():null;
    if(!c||!c.enabled||!c.base||!c.key||!c.model){st.textContent='还没连接 API：到「设置 → 副文字 API」或「文字 API」填好再来。';return}
    split.disabled=true;st.textContent='正在分类…（'+(c.sub?'副文字 API':'主文字 API')+'）';
    const parts=PARTS.map(p=>`${p.id}（${p.name}）：${p.tip.split('例：')[0]}`).join('\n');
    const prompt=`把下面这段手机桌面 CSS 拆分归类。输出 JSON，键为：global（只放 --ice-text、--ice-muted、--ice-50、--ice-100、--ice-200、--ice-300、--ice-glass、--ice-border、--ice-dock、--theme-accent 这些颜色变量）以及下面这些分区：
${parts}
每个值都是一段只含「属性: 值;」的文字，不写选择器、大括号、url()、var()、!important。只能用这些属性：${[...PROPS].join('、')}。用不上的分区给空字符串。不属于任何分区、或用了不支持写法的内容直接丢掉。只输出 JSON。

CSS：
${src.slice(0,8000)}`;
    try{
      const endpoint=c.base.endsWith('/chat/completions')?c.base:c.base.replace(/\/+$/,'')+'/chat/completions';
      const ctl=new AbortController();const tm=setTimeout(()=>ctl.abort(),120000);
      let r;try{r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},body:JSON.stringify({model:c.model,messages:[{role:'system',content:'你是 CSS 整理助手，只输出 JSON。'},{role:'user',content:prompt}],stream:false}),signal:ctl.signal,credentials:'omit'})}finally{clearTimeout(tm)}
      if(!r.ok)throw Error('接口返回 HTTP '+r.status);
      const j=await r.json();const txt=j?.choices?.[0]?.message?.content||'';const m=txt.match(/\{[\s\S]*\}/);if(!m)throw Error('AI 没有按格式返回');
      const out=JSON.parse(m[0]);const filled=[],dropped=[];
      PARTS.forEach(p=>{const v=String(out[p.id]||'').replace(/!important/gi,'').trim();if(!v)return;try{parse(v);$('deskPart-'+p.id).value=v;filled.push(p.name)}catch(e){dropped.push(p.name)}});
      if(typeof out.global==='string')g.value=out.global.trim();
      st.textContent=(filled.length?'已拆到：'+filled.join('、')+'。':'没有可以放进分区的内容。')+(dropped.length?'（'+dropped.join('、')+' 的内容格式不对，没放进去）':'')+' 检查一下，再点「保存桌面美化」。';
    }catch(e){st.textContent='分类失败：'+(e.name==='AbortError'?'超时':e.message);if(window.snowLog)window.snowLog('桌面 CSS 分类',e.message||String(e))}
    finally{split.disabled=false}
  };
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
window.snowDesktopParts={apply,parse,PARTS,draft(){const o={};PARTS.forEach(p=>{const t=$('deskPart-'+p.id);if(t)o[p.id]=t.value});return o}};
})();
