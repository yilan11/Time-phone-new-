/* Canonical calendar photo IndexedDB owner. Normal callers use save/clear;
   raw rollback is deliberately privileged to preserve even damaged prior records. */
(()=>{
'use strict';
const DB='snowfall-calendar-photo-v1',STORE='images',KEY='background';
function validBlob(value){
 return value instanceof Blob&&['image/webp','image/jpeg','image/png'].includes(value.type)&&value.size<=20*1024*1024;
}
function transact(action,value){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open(DB,1);
  let blocked=false;
  open.onupgradeneeded=()=>{
   if(blocked){open.transaction.abort();return;}
   if(!open.result.objectStoreNames.contains(STORE))open.result.createObjectStore(STORE);
  };
  open.onblocked=()=>{blocked=true;reject(new Error('日历图片存储被其他页面阻塞'))};
  open.onerror=()=>reject(open.error||new Error('无法打开日历图片存储'));
  open.onsuccess=()=>{
   const db=open.result;if(blocked){db.close();return;}
   let tx;
   try{
    tx=db.transaction(STORE,action==='get'?'readonly':'readwrite');
    const store=tx.objectStore(STORE);
    const request=action==='get'?store.get(KEY):action==='put'?store.put(value,KEY):store.delete(KEY);
    // IndexedDB get() cannot distinguish a missing key from a stored undefined.
    // Read presence and value within the same readonly transaction.
    const presence=action==='get'?store.count(KEY):null;
    let requestError;
    for(const req of [request,presence].filter(Boolean))req.onerror=()=>{requestError=req.error||new Error('日历图片存储操作失败')};
    tx.oncomplete=()=>{db.close();if(requestError)reject(requestError);else resolve(presence?{present:presence.result===1,value:request.result}:request.result)};
    tx.onabort=()=>{db.close();reject(tx.error||requestError||new Error('日历图片存储事务中断'))};
   }catch(error){try{tx?.abort()}catch{}db.close();reject(error)}
  };
 });
}
const readRaw=()=>transact('get');
const clear=()=>transact('delete');
function save(blob){
 if(!validBlob(blob))return Promise.reject(new Error('日历背景图片数据无法识别或超过 20 MB'));
 return transact('put',blob);
}
function restoreRawForRollback(snapshot){return snapshot.present?transact('put',snapshot.value):clear()}
window.snowfallCalendarPhotoStore=Object.freeze({validBlob,readRaw,save,clear,restoreRawForRollback});
})();
