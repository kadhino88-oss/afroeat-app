'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=require('../services/orderRecovery.cjs'),S=require('../services/sessionPolicy');
const A='a'.repeat(24),B='b'.repeat(24),O='c'.repeat(24),P='d'.repeat(24),H='4f2648',J='1234',legacy='afroeat-1790000000000-xxyyzz';
const order=(id=O,user=A,extra={})=>({_id:id,user:{_id:user},status:'Confirmée',paymentStatus:'Payé',...extra});
const payload={restaurant:'e'.repeat(24),items:[{menuItem:'f'.repeat(24),quantity:2}],fulfillment:'pickup',tipAmount:2,quotedTotal:28,quotedCurrency:'CHF'};
function make(){const m=new Map();return {m,getItem:async k=>m.get(k)??null,setItem:async(k,v)=>m.set(k,v),getAllKeys:async()=>[...m.keys()],multiRemove:async ks=>ks.forEach(k=>m.delete(k))}}
const src=fs.readFileSync(path.join(__dirname,'../services/orderService.js'),'utf8');
function harness(storage,post,read){const start=src.indexOf('const fingerprintPayload ='),end=src.indexOf('\n\nexport const getOrderQuote',start);const body=src.slice(start,end).replaceAll('export const ','const ');const calls=[];const apiPost=async(endpoint,payload,token,opts)=>{calls.push({payload,opts,token});return post(payload,token)};
 const result=new Function('normalizeArray','normalizeText','AsyncStorage','apiPost','ensureEndpoint','API_ENDPOINTS','normalizeOrderPayload','normalizeObject','orderRecovery','getOrderById',body+'\nreturn {createOrder,retirePendingOrder,fingerprintPayload};')(x=>Array.isArray(x)?x:[],x=>String(x??'').trim(),storage,apiPost,x=>x,{orders:{create:'/orders'}},r=>r.order,x=>x,R,read);return {...result,calls};}
test('legacy keys migrate per account and A retirement never clears B or global legacy',async()=>{
 const s=make();s.m.set('@afroeat/pending-order:'+H,legacy);const a=await R.prepareRecovery(s,A,H),b=await R.prepareRecovery(s,B,H);
 assert.equal(a.key,legacy);assert.equal(b.key,legacy);assert.notEqual(a.storageKey,b.storageKey);
 assert.equal(await R.bindRecovery(s,a,order(O,B)),false);assert.equal(await R.bindRecovery(s,a,order()),true);assert.equal(await R.bindRecovery(s,b,order(P,B)),true);
 assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order()}),1);assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order()}),1);
 const next=await R.prepareRecovery(s,A,H);assert.equal(next.key,'afroeat-v2-'+H+'-'+O);assert.notEqual(next.key,a.key);
 assert.equal((await R.prepareRecovery(s,B,H)).key,legacy);assert.equal(s.m.get('@afroeat/pending-order:'+H),legacy);
 assert.equal(await R.bindRecovery(s,a,order()),false);assert.equal(await R.bindRecovery(s,next,order()),false);assert.equal(await R.bindRecovery(s,next,order('9'.repeat(24))),true);
 assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order()}),0);assert.equal((await R.prepareRecovery(s,A,H)).key,next.key);
});
test('fresh generation across independent runtimes deterministic, valid <=128; different cart separate',async()=>{
 const s=make(),t=make();const a=await R.prepareRecovery(s,A,H),b=await R.prepareRecovery(t,A,H);assert.equal(a.key,b.key);assert.match(a.key,/^[a-z0-9-]{1,128}$/);
 const same=await Promise.all([R.prepareRecovery(s,A,H),R.prepareRecovery(s,A,H)]);assert.equal(same[0].key,same[1].key);assert.notEqual((await R.prepareRecovery(s,A,J)).key,a.key);
});
test('read/write/readback failures, malformed legacy and missing identity fail closed before POST',async()=>{
 for(const storage of [{...make(),getItem:async()=>{throw Error('read')}},{...make(),setItem:async()=>{throw Error('write')}},{...make(),setItem:async()=>{}}]){
  const h=harness(storage,async()=>{throw Error('unexpected POST')},async()=>null);await assert.rejects(h.createOrder(payload,'fixture-token',A),e=>e.code==='ORDER_RECOVERY_STORAGE_UNAVAILABLE');assert.equal(h.calls.length,0);
 }
 const s=make();s.m.set('@afroeat/pending-order:'+H,'bad');await assert.rejects(R.prepareRecovery(s,A,H));assert.equal(s.m.size,1);await assert.rejects(R.prepareRecovery(s,'bad',H));
 const h=harness(make(),async()=>{throw Error('unexpected POST')},async()=>null);await assert.rejects(h.createOrder(payload,'',A));assert.equal(h.calls.length,0);
});
test('no retirement if unbound, wrong owner/order, cancelled, unpaid cash, refunded, busy or failed marker',async()=>{
 const s=make(),a=await R.prepareRecovery(s,A,H);assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order()}),0);assert.equal(await R.bindRecovery(s,a,order()),true);
 for(const bad of [order(O,B),order(P,A),order(O,A,{status:'Annulée'}),order(O,A,{paymentStatus:'Non payé',paymentMethod:'cash'}),order(O,A,{paymentStatus:'Remboursé'})])assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:bad}),0);
 assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order(),isBusy:()=>true}),0);
 const set=s.setItem;s.setItem=async()=>{};assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order()}),0);assert.equal((await R.prepareRecovery(s,A,H)).key,a.key);s.setItem=set;
 assert.equal(await R.retireRecovery(s,{clientId:A,orderId:O,order:order()}),1);
 for(const [k,v] of s.m)assert.equal(R.isValidStoredRecoveryEntry(k,v),true);
 assert.equal(R.isValidStoredRecoveryEntry(a.storageKey,JSON.stringify({version:2,key:a.key,orderId:O,token:'private'})),false);
});
test('real create binds exact API user; retirement fresh GET only, new POST only explicit, old proof cannot clear generation',async()=>{
 const s=make();let reads=0,posts=0;const h=harness(s,async()=>({order:order(++posts===1?O:P,A,{paymentStatus:'Non payé',status:'En attente'})}),async()=>{reads++;return order()});
 const first=await h.createOrder(payload,'fixture-token',A);assert.equal(first.order._id,O);assert.ok([...s.m.values()].some(v=>v.includes(O)));const k=h.calls[0].opts.headers['Idempotency-Key'];
 assert.equal(await h.retirePendingOrder(O,A,'fixture-token'),1);assert.equal(reads,1);assert.equal(h.calls.length,1);
 await h.createOrder(payload,'fixture-token',A);assert.equal(h.calls.length,2);assert.notEqual(h.calls[1].opts.headers['Idempotency-Key'],k);assert.equal(await h.retirePendingOrder(O,A,'fixture-token'),0);
});
test('real account switch and logout: no cross-account result; only opaque valid recovery persists',async()=>{
 const s=make();let done;const h=harness(s,async()=>new Promise(r=>{done=r}),async()=>order());const p=h.createOrder(payload,'fixture-a',A);await assert.rejects(h.createOrder(payload,'fixture-b',B),e=>e.code==='ORDER_INTENT_IN_FLIGHT');await new Promise(r=>setImmediate(r));assert.equal(h.calls.length,1);done({order:order()});await p;
 const rkey=[...s.m.keys()][0];s.m.set('@afroeat_token','fake');s.m.set('@afroeat_user','private');s.m.set('@afroeat/pending-order:abc',legacy);s.m.set('@afroeat/order-recovery-v2:'+A+':123','{"token":"not allowed"}');await S.clearAppStorage(s);
 assert.ok(s.m.has(rkey)&&s.m.has('@afroeat/pending-order:abc'));assert.ok(!s.m.has('@afroeat_token')&&!s.m.has('@afroeat_user')&&!s.m.has('@afroeat/order-recovery-v2:'+A+':123'));
 await S.clearAppStorage(s,{preserveRecovery:false});assert.equal(s.m.size,0);
});
