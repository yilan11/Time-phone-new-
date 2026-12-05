(() => {
  'use strict';
  const keys = Object.freeze(['tarot_history_v1','tarot_daily_v1','tarot_flip_v1','tarot_spreads_v1','tarot_interp_v1']);
function validTarotValue(k,v){
 if(v===null)return true;
 if(k==='tarot_history_v1')return Array.isArray(v)&&v.length<=30&&v.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&Number.isFinite(x.ts)&&typeof x.spread==='string'&&typeof x.q==='string'&&Array.isArray(x.cards)&&x.cards.length<=12&&x.cards.every(c=>c&&typeof c==='object'&&typeof c.key==='string'&&typeof c.pos==='string'&&typeof c.rev==='boolean'));
 if(k==='tarot_daily_v1')return !!v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.date==='string'&&typeof v.key==='string'&&typeof v.rev==='boolean';
 if(k==='tarot_flip_v1')return v==='manual'||v==='auto';
 if(k==='tarot_spreads_v1')return Array.isArray(v)&&v.length<=50&&v.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&typeof x.id==='string'&&typeof x.name==='string'&&Array.isArray(x.positions)&&x.positions.length>=1&&x.positions.length<=12&&x.positions.every(p=>typeof p==='string'&&p.length>0));
 if(k==='tarot_interp_v1')return !!v&&typeof v==='object'&&!Array.isArray(v)&&
  (v.mode===undefined||['standard','custom','char'].includes(v.mode))&&
  (v.name===undefined||typeof v.name==='string')&&(v.persona===undefined||typeof v.persona==='string')&&
  (v.charVer===undefined||['serious','fun'].includes(v.charVer))&&(v.charStyle===undefined||typeof v.charStyle==='string');
 return false;
}
  window.snowfallTarotRecord = Object.freeze({ keys, validRecord: validTarotValue });
})();
