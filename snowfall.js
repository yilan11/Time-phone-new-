/* 雪落机启动层：独立作用域，不读写本地存储。 */
(()=>{'use strict';
const root=document.getElementById('snowfall-splash');if(!root)return;
const previewMode=['preview=desk','preview=comm','preview=enc'].some(v=>location.search.includes(v));
const $=id=>root.querySelector('#sf-'+id),stage=$('stage'),DURATION=6300;
let animations=[],time=0,ready=false,raf=0,last=0,done=false,resize,observer;
const siblings=[...root.parentElement.children].filter(n=>n!==root);
const inertBefore=siblings.map(n=>n.inert);
const timer=setTimeout(()=>finish('watchdog'),12000);
function finish(reason){if(done)return;done=true;clearTimeout(timer);cancelAnimationFrame(raf);cancelAnimationFrame(resize);observer?.disconnect();if(previewMode){root.hidden=false;root.style.display='block';root.style.visibility='visible';root.style.animation='none';if(reason==='complete'){animations.forEach(a=>{try{a.pause();a.currentTime=DURATION}catch(_){}});root.dataset.previewStatus='looping';setTimeout(()=>{if(!previewMode)return;done=false;time=0;last=0;build();raf=requestAnimationFrame(tick)},900);}else{animations.forEach(a=>a.cancel());root.dataset.previewFailure=reason;const note=document.createElement('div');note.textContent='开屏预览诊断：'+reason;note.style.cssText='position:absolute;left:8px;right:8px;bottom:8px;z-index:9999;padding:10px 12px;border-radius:10px;background:#fff;color:#5b4b79;font:12px/1.5 sans-serif;text-align:center;box-shadow:0 2px 12px #55448822';stage.append(note);}}else{animations.forEach(a=>a.cancel());root.hidden=true;siblings.forEach((n,i)=>n.inert=inertBefore[i]);}document.dispatchEvent(new CustomEvent('snowfall:complete',{detail:{preview:previewMode,duration:DURATION,reason}}));}
let lastSkipClick=null;
root.style.touchAction='manipulation';
root.addEventListener('click',()=>{if(done)return;const now=performance.now();if(lastSkipClick!==null&&now-lastSkipClick<=450){lastSkipClick=null;finish('skip');}else{lastSkipClick=now;}});
window.snowfallSplash={skip:()=>finish('skip'),getState:()=>({ready,time,ended:done,animations:animations.length,particles:root.querySelectorAll('.dot').length})};
try{
const particles=[];
// 固定种子与爪印轮廓分布，保证重播及拖动时光点不会随机抖动。
let seed=71;const random=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
const pads=[[-.085,-.085,.027,.036],[-.035,-.13,.027,.034],[.035,-.13,.027,.034],[.085,-.085,.027,.036],[0,.015,.082,.06]];
for(let i=0;i<64;i++){
 const p=document.createElement('i');p.className='dot';p.style.width=p.style.height=(2+random()*4)+'px';
 p.style.background=['#b6abdb','#b3c7e4','#cec1e4'][i%3];$('particles').append(p);
 const pad=pads[i%5],a=random()*Math.PI*2,r=Math.sqrt(random());
 particles.push({el:p,x:pad[0]+Math.cos(a)*pad[2]*r,y:pad[1]+Math.sin(a)*pad[3]*r,angle:random()*Math.PI*2,travel:.16+random()*.34});
}
function add(el,frames){const a=el.animate(frames.map(({t,...f})=>({...f,offset:t/DURATION})),{duration:DURATION,fill:'both',easing:'linear'});a.pause();a.currentTime=time;animations.push(a)}
// 每个动作节点仍使用原 PNG；新增的只是位置/转向过渡，不重绘或替换角色模型。
const alphaBounds=new WeakMap();
function visibleCenterOffset(el){
 if(alphaBounds.has(el))return alphaBounds.get(el);
 let dx=0,dy=0;
 try{
  const iw=el.naturalWidth,ih=el.naturalHeight,canvas=document.createElement('canvas');
  canvas.width=iw;canvas.height=ih;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(el,0,0);
  const data=ctx.getImageData(0,0,iw,ih).data;
  let minX=iw,minY=ih,maxX=-1,maxY=-1;
  for(let y=0;y<ih;y++)for(let x=0;x<iw;x++)if(data[(y*iw+x)*4+3]>12){if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;}
  if(maxX>=minX){dx=((minX+maxX+1)/2-iw/2)*(el.getBoundingClientRect().width/iw);dy=((minY+maxY+1)/2-ih/2)*(el.getBoundingClientRect().height/ih);}
 }catch(e){console.warn('角色透明边距校正不可用，使用图片画布中心',e)}
 const result={x:dx,y:dy};alphaBounds.set(el,result);return result;
}
function sprite(id,points){
 const el=typeof id==='string'?$(id):id,w=stage.clientWidth,h=stage.clientHeight,offset=visibleCenterOffset(el);
 add(el,points.map(([t,x,y,s,o,r=0,easing])=>({t,opacity:o,transform:`translate(-50%,-50%) translate(${x*w-offset.x*s}px,${y*h-offset.y*s}px) scale(${s}) rotate(${r}deg)`,...(easing?{easing}:{})})));
}
function opacity(id,points){add($(id),points.map(([t,opacity])=>({t,opacity})));}
function build(){
 animations.forEach(a=>a.cancel());animations=[];
 // 1. 蹲下蓄力：保留原图比例，只用轻微重心起伏与停顿表现呼吸/蓄力。
 // 落地姿势：在跃入尾段交叉淡入，接住从右上方飞来的动作，不改变原始猫图。
 // 严格单帧交接：跳跃图完全消失后才显示落地图，避免两张完整猫图叠影。
sprite('crouch',[[0,.08,.16,.74,0,-8],[1120,.08,.16,.74,0,-8],[1130,.08,.16,.74,1,0],[1430,.08,.16,.74,1,0],[1440,.08,.16,.74,0,0],[6300,.08,.16,.74,0]]);
 // 2. 起跳与腾空：沿原有方向分段加速、越过最高点、再自然下落；主节点时序不变。
 // 入场主动作：从右上方画框外斜向左下跳入；使用原始 cat-leap.png，不重绘角色。
 // 右上方入场：位置向左下移动的同时逐渐放大；在落地帧出现前完全淡出。
sprite('leap',[[0,.92,-.72,.58,0,-18],[90,.88,-.66,.60,1,-17,'cubic-bezier(.2,.8,.2,1)'],[280,.72,-.48,.65,1,-15],[480,.53,-.29,.71,1,-12],[680,.34,-.10,.78,1,-8],[850,.19,.04,.84,1,-4],[980,.08,.16,.89,1,0,'cubic-bezier(.35,0,.65,1)'],[1080,.08,.16,.91,1,2],[1110,.08,.16,.91,0,0],[6300,.08,.16,.91,0]]);
 // 3. 正面接近：逐步减速，靠近屏幕时轻轻回弹，避免突然放大/瞬移。
 // 正面靠近镜头：落地姿势先完全退场，再由正面图单独出现；持续放大模拟靠近观众。
// 3. 正面直扑镜头：沿画面中心轴向观众快速靠近，不再从画面下方冒出；随后交给原拍屏图。
// 3. 正面扑近：保持原猫图，持续放大至画面边缘；在原拍屏图淡入时缓慢退场，避免硬切。
sprite('front',[[0,0,.04,.48,0],[1430,0,.04,.48,0,0],[1450,0,.04,.54,1,0,'cubic-bezier(.2,.7,.2,1)'],[1650,0,.03,.68,1,0],[1880,0,.02,.84,1,0],[2110,0,.01,1.02,1,0],[2340,0,0,1.20,1,0],[2570,0,0,1.42,1,0],[2780,0,0,1.58,1,0],[3000,0,0,1.68,.94,0],[3220,0,0,1.76,.62,0],[3420,0,0,1.82,.22,0],[3570,0,0,1.82,0,0],[6300,0,0,1.82,0]]);
 // 4. 拍屏：沿用原拍屏素材与原有拍屏时段，只加入前探、接触、轻微回弹的过渡。
 // 原拍屏 PNG：猫咪从正面直扑至镜头前，再把前爪伸向屏幕正中央；不再从下方上冒。
// 4. 原拍屏参考图柔和接入：只渐显原图已有的掌垫，不重画爪印/文字，也不改变后续拍屏装饰帧。
sprite('pat',[[0,.20,.02,.82,0],[2500,.20,.02,.82,0,0],[2700,.20,.02,.86,.08,0,'cubic-bezier(.2,.7,.2,1)'],[2900,.19,.01,.96,.20,0],[3100,.18,.01,1.10,.40,0],[3280,.17,0,1.27,.66,0],[3420,.16,0,1.43,.88,0],[3520,.15,0,1.54,1,0],[3570,.15,0,1.56,0,0],[3700,.15,0,1.56,0,0],[6300,.15,0,1.56,0]]);
 opacity('flash',[[0,0],[3300,0],[3420,.95],[3530,1],[3680,0],[6300,0]]);
 sprite('paw',[[0,0,0,.70,0],[3490,0,0,.70,0,-8],[3650,0,0,1.12,1,2],[3830,0,0,1,1,0],[4190,0,0,1,1,0],[4440,0,0,1.10,0,0],[6300,0,0,1.1,0]]);
 sprite('star',[[0,-.30,-.22,.5,0,-20],[1000,-.30,-.22,.5,0,-20],[1270,-.32,-.25,1,1,0],[1630,-.34,-.28,.7,0,18],[6300,0,0,1,0]]);
 sprite('sparkle',[[0,.30,-.20,.4,0],[2110,.30,-.20,.4,0],[2430,.29,-.23,1,1],[2810,.30,-.26,.6,0],[6300,0,0,1,0]]);
 sprite('soft',[[0,-.29,.07,.5,0],[2270,-.29,.07,.5,0],[2500,-.29,.02,1.2,.9],[2800,-.29,-.01,.6,0],[6300,0,0,1,0]]);
 sprite('accent',[[0,.38,-.04,.7,0],[430,.38,-.04,.7,0],[560,.38,-.07,.95,1],[740,.39,-.10,.9,0],[6300,0,0,1,0]]);
 for(const p of particles){const ex=p.x+Math.cos(p.angle)*p.travel,ey=p.y+Math.sin(p.angle)*p.travel*.60;
 sprite(p.el,[[0,p.x,p.y,.3,0],[4190,p.x,p.y,.3,0],[4380,p.x,p.y,1,.9],[4700,p.x+(ex-p.x)*.38,p.y+(ey-p.y)*.38,1,.8],[5050,ex,ey-.02,.45,0],[6300,ex,ey-.02,.45,0]]);}
 add($('welcome'),[{t:0,opacity:0,transform:'translateY(10px)'},{t:4980,opacity:0,transform:'translateY(10px)'},{t:5300,opacity:1,transform:'translateY(0px)'},{t:5790,opacity:1,transform:'translateY(0px)'},{t:6180,opacity:0,transform:'translateY(-5px)'},{t:6300,opacity:0,transform:'translateY(-5px)'}]);
 opacity('veil',[[0,1],[5950,1],[6300,0]]);
 render(time);
}

function render(t){time=Math.max(0,Math.min(DURATION,Number.isFinite(t)?t:0));for(const a of animations)a.currentTime=time;root.dataset.time=String(Math.round(time));}
function tick(now){if(done)return;if(last)render(time+now-last);last=now;if(time>=DURATION){finish('complete');return}raf=requestAnimationFrame(tick);}
observer=new ResizeObserver(()=>{if(!ready||done)return;cancelAnimationFrame(resize);resize=requestAnimationFrame(()=>{try{build()}catch(e){console.warn('开屏尺寸调整失败',e);finish('error')}})});observer.observe(stage);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!done)finish('background')});
// 预览链接必须能看到完整开屏；仅正式使用时尊重系统的减少动态效果设置。
if(!previewMode&&matchMedia('(prefers-reduced-motion: reduce)').matches){finish('reduced-motion');return}
if(typeof stage.animate!=='function'){finish('unsupported');return}
const imgs=[...stage.querySelectorAll('img')];
Promise.all(imgs.map(im=>new Promise((resolve,reject)=>{if(im.complete){im.naturalWidth?resolve():reject(new Error('PNG unavailable'));return}im.onload=resolve;im.onerror=()=>reject(new Error('PNG unavailable'))}))).then(()=>{if(done)return;ready=true;build();siblings.forEach(n=>n.inert=true);raf=requestAnimationFrame(tick)}).catch(e=>{console.warn('开屏素材未能加载，直接进入桌面',e);finish('asset-error')});
}catch(e){console.warn('开屏未能启动，直接进入桌面',e);finish('error')}
})();
