'use strict';
// Persistent recovery stores only account/order IDs and opaque keys/hashes.
// A per-order immutable completion marker never overwrites a newer attempt.
const RECOVERY='@afroeat/order-recovery-v2:';
const COMPLETE='@afroeat/order-recovery-complete-v2:';
const LEGACY='@afroeat/pending-order:';
const isId=v=>typeof v==='string'&&/^[a-f0-9]{24}$/i.test(v);
const isHash=v=>typeof v==='string'&&/^[a-f0-9]{1,8}$/.test(v);
const normalizeId=v=>String(v?._id??v?.id??v??'').trim().toLowerCase();
const validLegacy=k=>typeof k==='string'&&/^afroeat-\d+-[a-z0-9]{1,12}$/.test(k);
const validKey=(k,h)=>validLegacy(k)||(typeof k==='string'&&k.startsWith('afroeat-v2-'+h+'-')&&/^(initial|[a-f0-9]{24})$/.test(k.slice(('afroeat-v2-'+h+'-').length)));
const recordKey=(clientId,hash)=>RECOVERY+clientId+':'+hash;
const markerKey=(clientId,hash,orderId)=>COMPLETE+clientId+':'+hash+':'+orderId;
const recoveryError=()=>Object.assign(new Error('Impossible de sécuriser la reprise de cette commande. Consulte tes commandes avant de réessayer.'),{code:'ORDER_RECOVERY_STORAGE_UNAVAILABLE'});
function parseRecord(raw,hash){
  if(raw==null)return null;
  const r=JSON.parse(raw);
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).sort().join(',')!=='key,orderId,version'||r.version!==2||!validKey(r.key,hash)||!(r.orderId===null||isId(r.orderId)))throw recoveryError();
  return r;
}
async function writeVerified(storage,k,v){
  await storage.setItem(k,v);
  if(await storage.getItem(k)!==v)throw recoveryError();
}
function parseStorageKey(k){
 if(typeof k!=='string')return null;
 if(k.startsWith(LEGACY)){const hash=k.slice(LEGACY.length);return isHash(hash)?{kind:'legacy',hash}:null}
 for(const [prefix,kind] of [[RECOVERY,'record'],[COMPLETE,'marker']]){
   if(!k.startsWith(prefix))continue;const a=k.slice(prefix.length).split(':');
   if(a.length!==(kind==='record'?2:3)||!isId(a[0])||!isHash(a[1])||(kind==='marker'&&!isId(a[2])))return null;
   return {kind,clientId:a[0],hash:a[1],orderId:a[2]};
 }
 return null;
}
function isValidStoredRecoveryEntry(k,v){
 const p=parseStorageKey(k);if(!p)return false;
 try{return p.kind==='legacy'?validLegacy(v):p.kind==='marker'?v==='1':parseRecord(v,p.hash)!==null}catch{return false}
}
async function prepareRecovery(storage,client,hash){
 const clientId=normalizeId(client);
 if(!isId(clientId)||!isHash(hash))throw recoveryError();
 const storageKey=recordKey(clientId,hash);
 try{
   const prior=parseRecord(await storage.getItem(storageKey),hash);
   let key;
   if(prior){
     if(!prior.orderId)return {key:prior.key,storageKey,clientId,hash};
     const completed=await storage.getItem(markerKey(clientId,hash,prior.orderId));
     if(completed==null)return {key:prior.key,storageKey,clientId,hash};
     if(completed!=='1')throw recoveryError();
     key='afroeat-v2-'+hash+'-'+prior.orderId;
   }else{
     const legacy=await storage.getItem(LEGACY+hash);
     if(legacy!=null&&!validLegacy(legacy))throw recoveryError();
     key=legacy??'afroeat-v2-'+hash+'-initial';
   }
   // Deterministic per-generation key also avoids two tabs inventing different keys.
   const value=JSON.stringify({version:2,key,orderId:null});
   await writeVerified(storage,storageKey,value);
   return {key,storageKey,clientId,hash};
 }catch{throw recoveryError()}
}
async function bindRecovery(storage,prepared,order){
 try{
   const orderId=normalizeId(order), owner=normalizeId(order?.user);
   if(!isId(orderId)||owner!==prepared.clientId)return false;
   if(prepared.key==='afroeat-v2-'+prepared.hash+'-'+orderId)return false;
   const prior=parseRecord(await storage.getItem(prepared.storageKey),prepared.hash);
   if(!prior||prior.key!==prepared.key||(prior.orderId&&prior.orderId!==orderId))return false;
   if(prior.orderId===orderId)return true;
   await writeVerified(storage,prepared.storageKey,JSON.stringify({...prior,orderId}));
   return true;
 }catch{return false}
}
function acceptedOrder(order,clientId,expectedOrderId){
 if(normalizeId(order)!==expectedOrderId||normalizeId(order?.user)!==clientId)return false;
 const status=String(order?.status||'');
 // Cash selected but unpaid is not definitive proof. Wait for paid status.
 return ['En attente','Confirmée','En préparation','En livraison','Livrée'].includes(status)&&order.paymentStatus==='Payé';
}
// Caller must pass a fresh authenticated order from the server, not URL/route data.
async function retireRecovery(storage,{clientId,orderId,order,isBusy=()=>false}){
 clientId=normalizeId(clientId);orderId=normalizeId(orderId);
 if(!isId(clientId)||!isId(orderId)||!acceptedOrder(order,clientId,orderId))return 0;
 try{
  const keys=await storage.getAllKeys(), matches=[];
  for(const k of Array.isArray(keys)?keys:[]){
   const p=parseStorageKey(k);if(p?.kind!=='record'||p.clientId!==clientId)continue;
   const prior=parseRecord(await storage.getItem(k),p.hash);
   if(prior?.orderId===orderId)matches.push({k,p,prior});
  }
  if(matches.length!==1)return 0;
  const {k,p,prior}=matches[0];
  if(isBusy(p.hash))return 0;
  const current=parseRecord(await storage.getItem(k),p.hash);
  if(!current||current.key!==prior.key||current.orderId!==orderId||isBusy(p.hash))return 0;
  const marker=markerKey(clientId,p.hash,orderId);
  const previous=await storage.getItem(marker);if(previous==='1')return 1;if(previous!=null)return 0;
  // The marker, not key deletion, retires this exact attempt without touching any other order.
  await writeVerified(storage,marker,'1');
  return 1;
 }catch{return 0}
}
module.exports={prepareRecovery,bindRecovery,retireRecovery,acceptedOrder,parseStorageKey,isValidStoredRecoveryEntry};
