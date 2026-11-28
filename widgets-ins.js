/* 雪落机 · 新小组件（ins 浅色低饱和）：清单、来信、拍立得。
   数据存 snowfall-inswidgets-v1。带 data-widget-self 的地方自己处理点击，不打开编辑面板。 */
(function(){
const KEY='snowfall-inswidgets-v1';
let data={todo:[{t:'给角色回一句晚安',d:false},{t:'整理世界书',d:false},{t:'喝一杯热可可',d:true}],polaroid:{img:'',cap:'今天的雪很软'}};
try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&typeof v==='object')data={...data,...v}}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch{alert('保存失败：浏览器存储空间不足。')}};
const h=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const svg=s=>{const t=document.createElement('template');t.innerHTML=s.trim();return t.content.firstChild};
const lives=new Map();const born=new WeakMap();
const reg=(node,draw)=>{lives.set(node,draw);born.set(node,Date.now())};
const redrawAll=()=>lives.forEach((f,n)=>{if(!n.isConnected&&Date.now()-born.get(n)>5000){lives.delete(n);return}try{f()}catch{}});
/* 只在桌面上、且不是编辑模式时才自己处理点击；预览和编辑模式交回原来的逻辑 */
const act=fn=>e=>{const t=e.currentTarget;if(!t.closest('#home')||document.getElementById('home')?.classList.contains('desktop-editing'))return;e.stopPropagation();fn(e)};

/* ---------- 清单 ---------- */
function todo(){
  const node=h('div','ins-w ins-todo');
  const head=h('div','ins-w-head');const title=h('span','ins-w-title','今天');const count=h('span','ins-w-count');head.append(title,count);
  const list=h('ul','ins-todo-list');
  const add=h('button','ins-todo-add','＋ 添加');add.type='button';add.dataset.widgetSelf='';
  add.onclick=act(e=>{const t=prompt('添加一件小事（最多 24 字）','');if(t&&t.trim()){data.todo.push({t:t.trim().slice(0,24),d:false});if(data.todo.length>8)data.todo=data.todo.slice(-8);save();redrawAll()}});
  node.append(head,list,add);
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

/* ---------- 来信：最新一条角色消息 ---------- */
function ago(t){const m=Math.round((Date.now()-t)/60000);if(!t||isNaN(m))return'';if(m<1)return'刚刚';if(m<60)return m+' 分钟前';const hh=Math.round(m/60);if(hh<24)return hh+' 小时前';const d=new Date(t);return (d.getMonth()+1)+'月'+d.getDate()+'日'}
function letter(){
  const node=h('button','ins-w ins-letter');node.type='button';node.dataset.widgetSelf='';
  const mark=h('span','ins-letter-mark','“');const top=h('div','ins-letter-top');const face=h('span','ins-letter-face');const who=h('div','ins-letter-who');const name=h('b');const when=h('small');who.append(name,when);top.append(face,who);
  const body=h('p','ins-letter-body');node.append(mark,top,body);
  let latest=null;
  const draw=()=>{let best=null;try{(window.comm&&window.comm.contacts||[]).forEach(c=>{const ms=(c.messages||[]).filter(m=>!m.mine&&m.text);const m=ms[ms.length-1];if(m&&(!best||(m.time||0)>(best.m.time||0)))best={c,m}})}catch{}
    latest=best;face.replaceChildren();
    if(!best){name.textContent='还没有来信';when.textContent='';body.textContent='去通讯里和角色聊聊吧。';face.textContent='·';return}
    const c=best.c;if(c.avatar&&/^data:image\/|^https?:|^snowfall-assets\//.test(c.avatar)){const im=h('img');im.src=c.avatar;im.alt='';face.append(im)}else face.textContent=(c.name||'?').slice(0,1);
    name.textContent=c.name||'角色';when.textContent=ago(best.m.time);body.textContent=String(best.m.text).replace(/^【演示回复】/,'').slice(0,80);
    node.setAttribute('aria-label','打开和'+(c.name||'角色')+'的聊天')};
  node.onclick=act(()=>{if(latest&&window.commOpenChat){window.commOpenChat(latest.c);if(typeof go==='function')go('chat')}else if(typeof go==='function')go('communications')});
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
  frame.append(pic,cap,date);node.append(frame,file);
  pic.onclick=act(()=>file.click());
  file.onchange=async()=>{const f=file.files[0];file.value='';if(!f)return;try{data.polaroid.img=await shrink(f);save();redrawAll()}catch(err){alert(err.message)}};
  cap.onclick=act(()=>{const v=prompt('照片下面写一句（最多 16 字）',data.polaroid.cap||'');if(v!==null){data.polaroid.cap=v.trim().slice(0,16);save();redrawAll()}});
  const draw=()=>{pic.replaceChildren();if(data.polaroid.img){const im=h('img');im.src=data.polaroid.img;im.alt='';pic.append(im)}else{pic.append(svg('<svg viewBox="0 0 120 90" class="ins-pol-empty"><path d="M0 70 L28 44 L44 56 L66 30 L92 58 L120 40 V90 H0Z"/><circle cx="92" cy="22" r="6"/></svg>'))}
    cap.textContent=data.polaroid.cap||'轻点写一句';const d=new Date();date.textContent=String(d.getFullYear()).slice(2)+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0')};
  reg(node,draw);draw();return {node,draw};
}
window.snowInsWidgets={todo,letter,polaroid,refresh:redrawAll};
setInterval(redrawAll,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)redrawAll()});
window.addEventListener('storage',e=>{if(e.key===KEY){try{data={...data,...JSON.parse(e.newValue)}}catch{}redrawAll()}});
})();
