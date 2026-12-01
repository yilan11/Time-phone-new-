/* 本地双人五子棋；独立存储，不依赖模型接口。 */
(()=>{'use strict';
const root=document.getElementById('app-gomoku');if(!root)return;
const board=root.querySelector('.gm-board'),status=root.querySelector('.gm-status'),undo=root.querySelector('.gm-undo'),restart=root.querySelector('.gm-restart');
const saveNote=root.querySelector('.gm-save'),actions=root.querySelector('.gm-actions');
const KEY='snowfall-gomoku-v1',N=15;let moves=[],cells=[],winner=0,storageReadable=true;
function win(grid,r,c,p){return [[1,0],[0,1],[1,1],[1,-1]].some(([dr,dc])=>{let count=1;for(const sign of [-1,1]){let y=r+dr*sign,x=c+dc*sign;while(y>=0&&y<N&&x>=0&&x<N&&grid[y*N+x]===p){count++;y+=dr*sign;x+=dc*sign}}return count>=5})}
function validMoves(value){
 if(!Array.isArray(value)||value.length>N*N)return false;
 const grid=Array(N*N).fill(0);
 for(let i=0;i<value.length;i++){
  const m=value[i];if(!Number.isInteger(m)||m<0||m>=N*N||grid[m])return false;
  const p=i%2+1;grid[m]=p;
  if(win(grid,Math.floor(m/N),m%N,p)&&i!==value.length-1)return false;
 }
 return true;
}
function warn(){saveNote.textContent=storageReadable?'':'棋局数据读取异常，已暂停保存。请先到「设置 → 备份导入与导出」导出备份；确认不需要恢复原棋局后，可明确重置。';resetStorage.hidden=storageReadable;}
function save(){
 if(!storageReadable){warn();return false}
 try{localStorage.setItem(KEY,JSON.stringify(moves));return true}
 catch{saveNote.textContent='浏览器未能保存，本局仅在当前页面保留。';return false}
}
function render(){
 const grid=Array(N*N).fill(0);winner=0;moves.forEach((m,i)=>{const p=i%2+1;grid[m]=p;if(win(grid,Math.floor(m/N),m%N,p))winner=p});
 cells.forEach((b,i)=>{const p=grid[i];b.className='gm-cell'+(p===1?' gm-black':p===2?' gm-white':'')+(moves.length&&moves[moves.length-1]===i?' gm-last':'');b.disabled=!!p||!!winner||!storageReadable;b.setAttribute('aria-label',`${Math.floor(i/N)+1}行${i%N+1}列，${p===1?'黑棋':p===2?'白棋':'空位'}`)});
 status.textContent=winner?`${winner===1?'黑棋':'白棋'}获胜！`:moves.length===N*N?'棋盘已满，本局和棋':`轮到${moves.length%2?'白棋':'黑棋'} · 第 ${moves.length+1} 手`;undo.disabled=!moves.length||!storageReadable;restart.disabled=!storageReadable;warn();
}
let resetStorage=document.createElement('button');resetStorage.type='button';resetStorage.className='gm-reset-storage';resetStorage.textContent='明确重置棋局数据';resetStorage.hidden=true;
resetStorage.addEventListener('click',()=>{
 if(!confirm('这会删除本机保存的五子棋棋局，且不可撤销。建议先导出备份。确定重置吗？'))return;
 try{localStorage.removeItem(KEY);storageReadable=true;moves=[];render();saveNote.textContent='棋局数据已明确重置。';}
 catch{saveNote.textContent='重置失败：浏览器未能删除棋局数据。';}
});
actions.append(resetStorage);
try{
 const raw=localStorage.getItem(KEY);
 if(raw!==null){
  const saved=JSON.parse(raw);
  if(!validMoves(saved))storageReadable=false;
  else moves=saved.slice();
 }
}catch{storageReadable=false}
for(let i=0;i<N*N;i++){const b=document.createElement('button');b.type='button';b.className='gm-cell';b.addEventListener('click',()=>{if(winner||moves.includes(i))return;moves.push(i);render();save()});board.append(b);cells.push(b)}
undo.addEventListener('click',()=>{moves.pop();render();save()});
restart.addEventListener('click',()=>{if(moves.length&&!confirm('要结束当前棋局并重新开始吗？'))return;moves=[];render();save()});
render();
})();
