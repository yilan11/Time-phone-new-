/* 雪落机 · 新小组件（ins 浅色低饱和）：清单、拍立得。
   数据存 snowfall-inswidgets-v1。带 data-widget-self 的地方自己处理点击，不打开编辑面板。 */
(function(){
const KEY='snowfall-inswidgets-v1';
let data={todo:[{t:'给角色回一句晚安',d:false},{t:'整理世界书',d:false},{t:'喝一杯热可可',d:true}],polaroid:{img:'',cap:'今天的雪很软'}},storageReadable=true;
function valid(v){return !!v&&typeof v==='object'&&!Array.isArray(v)&&
 (v.todo===undefined||(Array.isArray(v.todo)&&v.todo.length<=8&&v.todo.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&typeof x.t==='string'&&typeof x.d==='boolean'))) &&
 (v.polaroid===undefined||(v.polaroid&&typeof v.polaroid==='object'&&!Array.isArray(v.polaroid)&&
  (v.polaroid.img===undefined||typeof v.polaroid.img==='string')&&(v.polaroid.cap===undefined||typeof v.polaroid.cap==='string')))}
try{const raw=localStorage.getItem(KEY);if(raw!==null){const v=JSON.parse(raw);if(!valid(v))throw new Error('invalid widgets storage');data={...data,...v,polaroid:{...data.polaroid,...(v.polaroid||{})}}}}catch{storageReadable=false}
const save=()=>{if(!storageReadable)return false;try{localStorage.setItem(KEY,JSON.stringify(data));return true}catch{alert('保存失败：浏览器存储空间不足。');return false}};
function showWarning(node){if(!storageReadable||!node.querySelector('[data-inswidgets-storage-warning]')){if(storageReadable)return;const p=h('p','wb-tip','原始小组件数据无法读取，已暂停保存以保护旧数据。请先到「设置 → 备份导入与导出」导出备份，再修复或明确重置这份数据。');p.dataset.inswidgetsStorageWarning='';p.setAttribute('role','alert');node.prepend(p)}}
const h=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const svg=s=>{const t=document.createElement('template');t.innerHTML=s.trim();return t.content.firstChild};
const lives=new Map();const born=new WeakMap();
const reg=(node,draw)=>{lives.set(node,draw);born.set(node,Date.now())};
const redrawAll=()=>lives.forEach((f,n)=>{if(!n.isConnected&&Date.now()-born.get(n)>5000){lives.delete(n);return}try{f()}catch{}});
/* 只在桌面上、且不是编辑模式时才自己处理点击；预览和编辑模式交回原来的逻辑 */
const act=fn=>e=>{const t=e.currentTarget;if(!storageReadable||!t.closest('#home')||document.getElementById('home')?.classList.contains('desktop-editing'))return;e.stopPropagation();fn(e)};

/* ---------- 清单 ---------- */
function todo(){
  const node=h('div','ins-w ins-todo');
  const head=h('div','ins-w-head');const title=h('span','ins-w-title','今天');const count=h('span','ins-w-count');head.append(title,count);
  const list=h('ul','ins-todo-list');
  const add=h('button','ins-todo-add','＋ 添加');add.type='button';add.dataset.widgetSelf='';
  add.onclick=act(e=>{const t=prompt('添加一件小事（最多 24 字）','');if(t&&t.trim()){data.todo.push({t:t.trim().slice(0,24),d:false});if(data.todo.length>8)data.todo=data.todo.slice(-8);save();redrawAll()}});
  node.append(head,list,add);showWarning(node);
  const draw=()=>{list.replaceChildren();const items=data.todo;count.textContent=items.length?items.filter(x=>x.d).length+'/'+items.length:'';
    if(!items.length){list.append(h('li','ins-todo-empty','没有待办，留白也很好'));return}
    items.forEach((it,i)=>{const li=h('li','ins-todo-item'+(it.d?' is-done':''));
      const box=h('button','ins-todo-box');box.type='button';box.dataset.widgetSelf='';box.setAttribute('aria-label',(it.d?'取消完成：':'完成：')+it.t);
      box.append(svg('<svg viewBox="0 0 16 16"><path d="M4 8.2l2.6 2.6L12 5.4"/></svg>'));
      box.onclick=act(()=>{it.d=!it.d;save();redrawAll()});
      const txt=h('button','ins-todo-text',it.t);txt.type='button';txt.dataset.widgetSelf='';
      txt.onclick=act(()=>{const v=prompt('修改（清空就是删除）',it.t);if(v===null)return;if(!v.trim())data.todo.splice(i,1);else it.t=v.trim().slice(0,24);save();redrawAll()});
      li.append(box,txt);list.append(li)})};
  reg(node,draw);draw();return {node,draw};
}

/* ---------- 拍立得 ---------- */
function shrink(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file);const im=new Image();im.onload=()=>{const k=Math.min(1,700/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.82))};im.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('图片读不出来'))};im.src=u})}
function polaroid(){
  const node=h('div','ins-w ins-polaroid');
  const frame=h('div','ins-pol-frame');
  const pic=h('button','ins-pol-pic');pic.type='button';pic.dataset.widgetSelf='';pic.setAttribute('aria-label','更换照片');
  const cap=h('button','ins-pol-cap');cap.type='button';cap.dataset.widgetSelf='';
  const date=h('span','ins-pol-date');
  const file=h('input');file.type='file';file.accept='image/*';file.hidden=true;file.dataset.noPicker='';file.setAttribute('data-no-picker','');
  frame.append(pic,cap,date);node.append(frame,file);showWarning(node);
  pic.onclick=act(()=>file.click());
  file.onchange=async()=>{if(!storageReadable){showWarning(node);return}const f=file.files[0];file.value='';if(!f)return;try{data.polaroid.img=await shrink(f);save();redrawAll()}catch(err){alert(err.message)}};
  cap.onclick=act(()=>{const v=prompt('照片下面写一句（最多 16 字）',data.polaroid.cap||'');if(v!==null){data.polaroid.cap=v.trim().slice(0,16);save();redrawAll()}});
  const draw=()=>{pic.replaceChildren();if(data.polaroid.img){const im=h('img');im.src=data.polaroid.img;im.alt='';pic.append(im)}else{pic.append(svg('<svg viewBox="0 0 120 90" class="ins-pol-empty"><path d="M0 70 L28 44 L44 56 L66 30 L92 58 L120 40 V90 H0Z"/><circle cx="92" cy="22" r="6"/></svg>'))}
    cap.textContent=data.polaroid.cap||'轻点写一句';const d=new Date();date.textContent=String(d.getFullYear()).slice(2)+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0')};
  reg(node,draw);draw();return {node,draw};
}
window.snowInsWidgets={todo,polaroid,refresh:redrawAll};
setInterval(redrawAll,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)redrawAll()});
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==null){try{const v=JSON.parse(e.newValue);if(!valid(v))throw new Error('invalid widgets storage');data={...data,...v,polaroid:{...data.polaroid,...(v.polaroid||{})}};redrawAll()}catch{storageReadable=false;lives.forEach((_,node)=>showWarning(node))}}});
})();
