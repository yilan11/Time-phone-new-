/* 雪落机 · 从通讯跳去别的 App，返回时回到通讯原来的界面
   规则：当前在通讯的任何页面（列表、聊天、聊天设置、添加朋友、编辑角色……）跳到别的 App 时，记下当时的页面和标签。
   之后在那个 App 里一路返回，原本要回桌面的那一步，会改成回到记下的通讯页面。 */
(function(){
if(/[?&]preview=/.test(location.search))return;
const COMM=new Set(['communications','chat','chatSettings','chatHistorySearch','commFavorites','addFriend','commEditor']);
let back=null;
const active=()=>{const s=document.querySelector('.screen.active');return s?s.id:''};
const orig=go;
go=function(id){
  const from=active();
  if(COMM.has(from)&&!COMM.has(id)&&id!=='home'){back={screen:from,tab:typeof commTab!=='undefined'?commTab:null}}
  else if(id==='home'&&back&&!COMM.has(from)){const b=back;back=null;orig(b.screen);try{if(b.tab&&typeof commTab!=='undefined'){commTab=b.tab}if(b.screen==='communications'&&typeof renderComm==='function')renderComm();if(b.screen==='chat'&&typeof renderMessages==='function')renderMessages()}catch{}return}
  else if(COMM.has(id)||(id==='home'&&COMM.has(from)))back=null;
  return orig(id);
};
window.snowNavBack=()=>back;
})();
