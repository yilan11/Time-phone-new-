/* 雪落机启动层：独立作用域，不读写本地存储。 */
(()=>{'use strict';
const root=document.getElementById('snowfall-splash');if(!root)return;
const $=id=>root.querySelector('#sf-'+id),stage=$('stage'),DURATION=6300;
let animations=[],time=0,ready=false,raf=0,last=0,done=false,resize,observer;
const siblings=[...root.parentElement.children].filter(n=>n!==root);
const inertBefore=siblings.map(n=>n.inert);
const timer=setTimeout(()=>finish('watchdog'),12000);
function finish(reason){if(done)return;done=true;clearTimeout(timer);cancelAnimationFrame(raf);cancelAnimationFrame(resize);observer?.disconnect();animations.forEach(a=>a.cancel());root.hidden=true;siblings.forEach((n,i)=>n.inert=inertBefore[i]);document.dispatchEvent(new CustomEvent('snowfall:complete',{detail:{preview:false,duration:DURATION,reason}}));}
let lastSkipClick=null;
root.style.touchAction='manipulation';
root.addEventListener('click',()=>{if(done)return;const now=performance.now();if(lastSkipClick!==null&&now-lastSkipClick<=450){lastSkipClick=null;finish('skip');}else{lastSkipClick=now;}});
let paused=false,renderRef=()=>{};
window.snowfallSplash={skip:()=>finish('skip'),seek:t=>{paused=true;if(ready)renderRef(t)},getState:()=>({ready,time,ended:done,animations:animations.length,particles:root.querySelectorAll('.dot').length})};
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
function sprite(id,points){const w=stage.clientWidth,h=stage.clientHeight;add(typeof id==='string'?$(id):id,points.map(([t,x,y,s,o,r=0])=>({t,opacity:o,transform:`translate(-50%,-50%) translate(${x*w}px,${y*h}px) scale(${s}) rotate(${r}deg)`})));}
function opacity(id,points){add($(id),points.map(([t,opacity])=>({t,opacity})));}
function build(){
 animations.forEach(a=>a.cancel());animations=[];
 // 动作曲线：预备（蹲低、扭屁股）→ 抛物线起跳（拉伸、身体随方向倾斜）→ 落地压扁回弹 → 两次小跳靠近 → 拍屏。
 const OUT='cubic-bezier(.22,1,.36,1)',IN='cubic-bezier(.55,0,1,.45)',IO='cubic-bezier(.65,0,.35,1)',BACK='cubic-bezier(.34,1.56,.64,1)';
 const w=stage.clientWidth,h=stage.clientHeight;
 const track=(id,keys)=>add(typeof id==='string'?$(id):id,keys.map(k=>({t:k.t,opacity:k.o??1,easing:k.e||'linear',transform:`translate(-50%,-50%) translate(${k.x*w}px,${k.y*h}px) rotate(${k.r||0}deg) scale(${(k.s||1)*(k.sx||1)},${(k.s||1)*(k.sy||1)})`})));
 // 抛物线：x 匀速、y 二次曲线；倾角跟随速度方向，起跳和落地前略拉伸，最高点恢复。
 function arc(t0,t1,p0,p1,peak,s0,s1,n,face){const out=[];for(let i=0;i<=n;i++){const u=i/n,x=p0[0]+(p1[0]-p0[0])*u,y=p0[1]+(p1[1]-p0[1])*u-4*peak*u*(1-u);
   const dx=(p1[0]-p0[0])*w,dy=((p1[1]-p0[1])-4*peak*(1-2*u))*h,ang=Math.atan2(dy,Math.abs(dx))*180/Math.PI*face,str=Math.abs(1-2*u);
   out.push({t:t0+(t1-t0)*u,x,y,s:s0+(s1-s0)*u,sx:1+.13*str,sy:1-.1*str,r:Math.max(-26,Math.min(26,ang*.55))})}return out}
 const CR=[.30,.16],LAND=[-.12,.11];
 track('crouch',[{t:0,x:.44,y:.16,s:.66,o:0,r:-4},{t:300,x:CR[0],y:CR[1],s:.74,e:OUT},{t:330,x:CR[0],y:CR[1],s:.74,e:IO},{t:430,x:CR[0],y:CR[1],s:.74,sy:.96,sx:1.02,e:IO},{t:520,x:CR[0],y:CR[1],s:.74,e:IO},
  {t:580,x:CR[0],y:CR[1]+.005,s:.74,sy:.92,sx:1.05,r:-3,e:IO},{t:640,x:CR[0],y:CR[1]+.005,s:.74,sy:.92,sx:1.05,r:3,e:IO},{t:700,x:CR[0],y:CR[1]+.005,s:.74,sy:.91,sx:1.05,r:-3,e:IO},{t:760,x:CR[0],y:CR[1]+.005,s:.74,sy:.9,sx:1.06,r:2,e:IN},
  {t:860,x:CR[0]+.01,y:CR[1]+.012,s:.74,sy:.8,sx:1.12,r:4},{t:880,x:CR[0]+.01,y:CR[1]+.012,s:.74,sy:.8,sx:1.12,r:4,o:0},{t:6300,x:CR[0],y:CR[1],s:.74,o:0}]);
 const leap=arc(870,1410,[CR[0]-.02,CR[1]-.02],LAND,.27,.78,.92,14,-1);
 track('leap',[{...leap[0],t:0,o:0},{...leap[0],t:860,o:0},...leap,{...leap.at(-1),t:1440,o:0},{...leap.at(-1),t:6300,o:0}]);
 // 地上的影子：跳得越高越小越淡。
 const sh=k=>({t:k.t,x:k.x,y:k.gy,s:k.s,o:k.o,e:k.e});
 const shadowKeys=[{t:0,x:.44,gy:.26,s:.6,o:0},{t:300,x:CR[0],gy:.26,s:.75,o:.9,e:OUT},{t:760,x:CR[0],gy:.26,s:.78,o:.9},{t:860,x:CR[0]+.01,gy:.26,s:.86,o:1}];
 for(const k of leap){const u=(k.t-870)/540,gy=.25+(.22-.25)*u,hgt=4*.27*u*(1-u);shadowKeys.push({t:k.t,x:k.x,gy,s:(.8+.1*u)*(1-hgt*1.6),o:1-hgt*2.6})}
 // 正面小猫：像真猫一样——落地缓冲 → 歪头看你 → 晃着身子走近 → 压低身体扭屁股瞄准 → 扑向屏幕。
 const X0=LAND[0],Y0=LAND[1],S0=.70;
 const fk=[{t:0,x:X0,y:Y0,s:S0,o:0,sy:.8,sx:1.14},{t:1400,x:X0,y:Y0,s:S0,o:0,sy:.8,sx:1.14,r:5},
  {t:1430,x:X0,y:Y0+.01,s:S0,sy:.8,sx:1.14,r:5,e:OUT},{t:1560,x:X0,y:Y0-.01,s:S0,sy:1.05,sx:.97,r:-1,e:IO},{t:1680,x:X0,y:Y0,s:S0,e:IO},
  {t:1820,x:X0,y:Y0,s:S0,r:-8,e:OUT},{t:1940,x:X0,y:Y0,s:S0,r:-7,e:IO}];
 const shadowKeys2=[{t:1430,x:X0,gy:.24,s:1.05,o:1},{t:1940,x:X0,gy:.24,s:1,o:1}];
 // 走近：四步，每步身体左右轻晃、上下轻点，同时变大（靠近镜头）。
 const W0=1940,W1=2420,X1=0,Y1=.03,S1=.98,steps=4;
 for(let i=1;i<=steps;i++){const u=i/steps,um=(i-.5)/steps,lerp=(a,b,v)=>a+(b-a)*v,ease=v=>v<.5?2*v*v:1-Math.pow(-2*v+2,2)/2;
   const tm=W0+(W1-W0)*um,te=W0+(W1-W0)*u,side=i%2?1:-1;
   fk.push({t:tm,x:lerp(X0,X1,ease(um))+side*.006,y:lerp(Y0,Y1,ease(um))-.012,s:lerp(S0,S1,ease(um)),r:side*3.5,sy:1.02,e:IO},
     {t:te,x:lerp(X0,X1,ease(u)),y:lerp(Y0,Y1,ease(u)),s:lerp(S0,S1,ease(u)),r:side*1,sy:.98,sx:1.01,e:IO});
   shadowKeys2.push({t:te,x:lerp(X0,X1,ease(u)),gy:lerp(.24,.22,u),s:lerp(1,1.35,ease(u)),o:1})}
 // 瞄准：压低、变宽，屁股左右扭三下（用小幅左右平移+倾斜表现），停顿一下。
 const A=W1;fk.push({t:A+90,x:X1,y:Y1+.018,s:S1,sy:.86,sx:1.08,e:IO},
  {t:A+150,x:X1+.008,y:Y1+.018,s:S1,sy:.86,sx:1.08,r:2.5,e:IO},{t:A+210,x:X1-.008,y:Y1+.018,s:S1,sy:.86,sx:1.08,r:-2.5,e:IO},{t:A+270,x:X1+.006,y:Y1+.018,s:S1,sy:.85,sx:1.09,r:2,e:IO},{t:A+330,x:X1,y:Y1+.02,s:S1,sy:.83,sx:1.1,e:IN},
 // 扑：后腿一蹬身体拉长、迅速变大冲向镜头，空中变成伸爪（交给拍屏）。
  {t:A+390,x:X1,y:Y1+.03,s:S1*1.25,sy:1.12,sx:.93,e:OUT},{t:A+450,x:X1,y:Y1+.12,s:S1*1.5,sy:1.06,sx:.96,o:.7,e:OUT},{t:A+500,x:X1,y:Y1+.17,s:S1*1.65,o:0},{t:6300,x:X1,y:Y1+.17,s:S1*1.65,o:0});
 track('front',fk);
 shadowKeys2.push({t:A+90,x:X1,gy:.22,s:1.45,o:1},{t:A+330,x:X1,gy:.22,s:1.5,o:1},{t:A+400,x:X1,gy:.22,s:1.1,o:.5},{t:A+470,x:X1,gy:.22,s:.9,o:0},{t:6300,x:X1,gy:.22,s:.9,o:0});
 track('shadow',[...shadowKeys,...shadowKeys2].sort((a,b)=>a.t-b.t).map(sh));
 // 拍屏：扑过来时爪子已经抬起，在屏幕前顿一下，再重重拍下。
 const P=A+400;
 track('pat',[{t:0,x:0,y:.36,s:1.18,o:0,r:-6},{t:P,x:0,y:.36,s:1.18,o:0,r:-6},{t:P+90,x:0,y:.27,s:1.26,o:1,r:-2,e:OUT},{t:P+290,x:0,y:.25,s:1.3,r:3,sy:1.03,e:IO},{t:P+340,x:0,y:.25,s:1.3,r:3,sy:1.03,e:IN},{t:P+460,x:0,y:.32,s:1.52,r:0,sy:.95,e:OUT},{t:P+560,x:0,y:.33,s:1.56,o:.6},{t:P+620,x:0,y:.34,s:1.58,o:0},{t:6300,x:0,y:.34,s:1.58,o:0}]);
 opacity('flash',[[0,0],[3300,0],[3420,.95],[3530,1],[3680,0],[6300,0]]);
 track('paw',[{t:0,x:0,y:0,s:.7,o:0,r:-8},{t:3470,x:0,y:0,s:.7,o:0,r:-8},{t:3640,x:0,y:0,s:1.14,r:2,e:OUT},{t:3820,x:0,y:0,s:1,e:BACK},{t:4190,x:0,y:0,s:1,e:IO},{t:4440,x:0,y:0,s:1.1,o:0},{t:6300,x:0,y:0,s:1.1,o:0}]);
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
renderRef=render;
function tick(now){if(done)return;if(paused){last=0;raf=requestAnimationFrame(tick);return}if(last)render(time+now-last);last=now;if(time>=DURATION){finish('complete');return}raf=requestAnimationFrame(tick);}
observer=new ResizeObserver(()=>{if(!ready||done)return;cancelAnimationFrame(resize);resize=requestAnimationFrame(()=>{try{build()}catch(e){console.warn('开屏尺寸调整失败',e);finish('error')}})});observer.observe(stage);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!done)finish('background')});
if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish('reduced-motion');return}
if(typeof stage.animate!=='function'){finish('unsupported');return}
const imgs=[...stage.querySelectorAll('img')];
Promise.all(imgs.map(im=>new Promise((resolve,reject)=>{if(im.complete){im.naturalWidth?resolve():reject(new Error('PNG unavailable'));return}im.onload=resolve;im.onerror=()=>reject(new Error('PNG unavailable'))}))).then(()=>{if(done)return;ready=true;build();siblings.forEach(n=>n.inert=true);raf=requestAnimationFrame(tick)}).catch(e=>{console.warn('开屏素材未能加载，直接进入桌面',e);finish('asset-error')});
}catch(e){console.warn('开屏未能启动，直接进入桌面',e);finish('error')}
})();
