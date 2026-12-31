'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const recovery=require('../services/orderRecovery.cjs');
const source=fs.readFileSync(path.join(__dirname,'../services/orderService.js'),'utf8');
const start=source.indexOf('const fingerprintPayload ='),stop=source.indexOf('\n/**\n * Retire only an exact mapped order',start);
assert.ok(start>=0&&stop>start);
const body=source.slice(start,stop).replace('export const createOrder','const createOrder');
function harness(post){
  const mem=new Map(),calls=[];
  const AsyncStorage={getItem:async k=>mem.get(k),setItem:async(k,v)=>mem.set(k,v)};
  const apiPost=async(endpoint,payload,token,opts)=>{calls.push({payload,opts});return post(payload,token)};
  const api=new Function('normalizeArray','normalizeText','AsyncStorage','apiPost','ensureEndpoint','API_ENDPOINTS','normalizeOrderPayload','normalizeObject','orderRecovery',body+'\nreturn {createOrder,fingerprintPayload};')(x=>Array.isArray(x)?x:[],x=>String(x??'').trim(),AsyncStorage,apiPost,x=>x,{orders:{create:'/orders'}},r=>r.order,x=>x,recovery);
  return {...api,createOrder:(p,t)=>api.createOrder(p,t,t==='fixture-b'?'b'.repeat(24):'a'.repeat(24)),calls,mem};
}
const payload={restaurant:'650000000000000000000001',items:[{menuItem:'650000000000000000000011',quantity:2}],fulfillment:'pickup',scheduledFor:'2026-12-29T18:30:00Z',tipAmount:2,promoCode:'TEST10',quotedTotal:28,quotedCurrency:'CHF'};
test('same pending order joins one request; simultaneous different intent rejects before POST',async()=>{
 let done;const h=harness(async()=>new Promise(r=>{done=r}));
 const first=h.createOrder(payload,'fixture-token'),same=h.createOrder({...payload},'fixture-token');
 await assert.rejects(h.createOrder({...payload,tipAmount:5},'fixture-token'),e=>e.code==='ORDER_INTENT_IN_FLIGHT');
 await new Promise(r=>setImmediate(r));assert.equal(h.calls.length,1);
 done({order:{_id:'fixture'}});const [a,b]=await Promise.all([first,same]);assert.equal(a.order._id,b.order._id);
});
test('settled changed intent reuses pending storage key; HTTP 409 propagates without retry or reset',async()=>{
 let n=0;const h=harness(async()=>{if(++n===2)throw Object.assign(new Error('Consulte tes commandes'),{status:409,data:{code:'IDEMPOTENCY_KEY_REUSED',existingOrderId:'650000000000000000000012'}});return {order:{_id:'fixture'}}});
 await h.createOrder(payload,'fixture-token');await assert.rejects(h.createOrder({...payload,tipAmount:5},'fixture-token'),e=>e.status===409);
 assert.equal(h.calls.length,2);assert.equal(h.calls[0].opts.headers['Idempotency-Key'],h.calls[1].opts.headers['Idempotency-Key']);assert.equal(h.mem.size,1);
 await h.createOrder({...payload,items:[{...payload.items[0],quantity:3}]},'fixture-token');assert.notEqual(h.calls[2].opts.headers['Idempotency-Key'],h.calls[0].opts.headers['Idempotency-Key']);
});
test('checkout recovery: conflict only navigates on explicit action; no payment or reset',()=>{
 const check=fs.readFileSync(path.join(__dirname,'../app/checkout.js'),'utf8');
 const pos=check.indexOf("if (error?.data?.code === 'IDEMPOTENCY_KEY_REUSED'"),end=check.indexOf("if (error?.data?.code === 'QUOTE_CHANGED')",pos);
 assert.ok(pos>0&&end>pos);const branch=check.slice(pos,end);
 let route=null,buttons=null;const Alert={alert:(title,message,b)=>{buttons=b}};const router={push:r=>{route=r}};
 const branchFn=new Function('error','Alert','router','t',branch);
 branchFn({data:{code:'IDEMPOTENCY_KEY_REUSED',existingOrderId:'650000000000000000000012'},message:'Consulte tes commandes'},Alert,router,x=>x);
 assert.equal(route,null);assert.ok(buttons&&buttons.length===2);buttons[1].onPress();assert.equal(route,'/order/650000000000000000000012');
 route=null;branchFn({code:'ORDER_INTENT_IN_FLIGHT',message:'En cours'},Alert,router,x=>x);buttons[1].onPress();assert.equal(route,'/(tabs)/orders');
 assert.doesNotMatch(branch,/createOrder\(|clearPendingOrderKeys\(|\/payment/);
 const guard=check.slice(check.indexOf('if (response?.duplicate === true'),check.indexOf('const serverAmount = Number'));
 assert.match(guard,/createdOrder\?\.paymentStatus !== 'Non payé'/);assert.match(guard,/router\.replace\(\`\/order\/\$\{orderId\}\`\)/);
});


test('account switch cannot receive another account’s in-flight order',async()=>{
 let done;const h=harness(async(payload,token)=>token==='fixture-a'?new Promise(r=>{done=r}):{order:{_id:'order-b'}});
 const first=h.createOrder(payload,'fixture-a');
 await assert.rejects(h.createOrder({...payload},'fixture-b'),e=>e.code==='ORDER_INTENT_IN_FLIGHT');
 await assert.rejects(h.createOrder({...payload},null),e=>e.code==='ORDER_RECOVERY_STORAGE_UNAVAILABLE');
 await new Promise(r=>setImmediate(r));assert.equal(h.calls.length,1);
 done({order:{_id:'order-a'}});
 assert.equal((await first).order._id,'order-a');
 const next=await h.createOrder(payload,'fixture-b');
 assert.equal(next.order._id,'order-b');assert.equal(h.calls.length,2);
 assert.equal(h.calls[0].opts.headers['Idempotency-Key'],h.calls[1].opts.headers['Idempotency-Key']);
 assert.equal(h.mem.size,2);
 for(const [key,value] of h.mem)assert.doesNotMatch(key+value,/fixture-[ab]/);
});
