'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const babel=require('@babel/core');
const {
 LEGACY_TOKEN_KEY:L,INSTALLATION_KEY:I,SECURE_TOKEN_KEY:S,
 createNativeSessionTokenStore,createWebSessionTokenStore,
}=require('../services/sessionTokenPolicy.cjs');
const {clearSessionStorage,finishSessionLogout}=require('../services/sessionPolicy.js');
const uid=n=>'f0000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
const env=(installation,token='fixture-token')=>JSON.stringify({v:2,installation,token});
function fixture({legacy='fixture-token',marker=null,raw=null,fail={}}={}){
 const events=[];const plain=new Map();const vault=new Map();let seq=0;
 if(legacy!==null)plain.set(L,legacy);if(marker!==null)plain.set(I,marker);if(raw!==null)vault.set(S,raw);
 const adapter=(label,data)=>({
   getItem:async k=>{events.push(label+':get:'+k);if(fail[label+':get:'+k])throw Error('fixture read');return data.get(k)??null;},
   setItem:async(k,v)=>{events.push(label+':set:'+k);if(fail[label+':set:'+k])throw Error('fixture write');if(!fail[label+':silent-set:'+k])data.set(k,v);},
   removeItem:async k=>{events.push(label+':remove:'+k);if(fail[label+':remove:'+k])throw Error('fixture delete');if(!fail[label+':silent-remove:'+k])data.delete(k);},
 });
 const storage={...adapter('plain',plain),getAllKeys:async()=>[...plain.keys()],multiRemove:async keys=>keys.forEach(k=>plain.delete(k))};
 const secure=adapter('vault',vault);
 const make=()=>createNativeSessionTokenStore({storage,secure,createInstallationId:()=>uid(++seq)});
 return {events,plain,vault,storage,secure,make,store:make(),fail};
}
test('legacy is read only; verified migration writes and reads vault before deleting plaintext',async()=>{
 const f=fixture();const snap=await f.store.read();
 assert.deepEqual(snap,{source:'native-legacy',token:'fixture-token'});
 assert.equal(f.vault.size,0);assert.ok(f.plain.has(L));
 await f.store.confirmRestored(snap);
 assert.equal(f.plain.has(L),false);assert.equal(f.vault.get(S),env(f.plain.get(I)));
 const i=f.events.indexOf('vault:set:'+S);const read=f.events.indexOf('vault:get:'+S,i+1);const remove=f.events.indexOf('plain:remove:'+L);
 assert.ok(i>=0&&read>i&&remove>read);
 const cold=await f.make().read();assert.equal(cold.source,'native-secure');
 await f.make().confirmRestored(cold);
});
test('vault failure, silent write, or marker failure never deletes the migration candidate',async()=>{
 for(const key of ['vault:set:'+S,'vault:silent-set:'+S,'plain:set:'+I,'plain:silent-set:'+I]){
  const f=fixture({fail:{[key]:true}});const snap=await f.store.read();
  await assert.rejects(f.store.confirmRestored(snap),{code:'SESSION_STORAGE_UNAVAILABLE'});
  assert.equal(f.plain.get(L),'fixture-token');assert.ok(!f.events.includes('plain:remove:'+L));
 }
});
test('failed legacy removal cannot produce authenticated migration or plaintext fallback',async()=>{
 const f=fixture({fail:{['plain:remove:'+L]:true}});
 const snap=await f.store.read();await assert.rejects(f.store.confirmRestored(snap),{code:'SESSION_STORAGE_UNAVAILABLE'});
 assert.ok(f.plain.has(L));assert.ok(f.plain.has(I));assert.equal(f.vault.has(S),false);
 await assert.rejects(f.make().read(),{code:'SESSION_STORAGE_UNAVAILABLE'});
 f.fail['plain:remove:'+L]=false;
 assert.equal(await f.make().read(),null);assert.equal(f.plain.has(L),false);
});
test('crash after vault write before installation marker rejects orphaned vault and legacy',async()=>{
 const f=fixture({marker:null,raw:env(uid(90))});
 assert.equal(await f.store.read(),null);assert.equal(f.vault.size,0);assert.equal(f.plain.has(L),false);
});
test('crash after marker before deletion purges duplicate only if the vault matches',async()=>{
 const f=fixture({marker:uid(90),raw:env(uid(90))});
 const snap=await f.store.read();assert.equal(snap.source,'native-secure');assert.equal(f.plain.has(L),false);
 const broken=fixture({marker:uid(90),raw:env(uid(90)),fail:{['plain:silent-remove:'+L]:true}});
 await assert.rejects(broken.store.read(),{code:'SESSION_STORAGE_UNAVAILABLE'});
 assert.ok(broken.plain.has(L));
});
test('missing vault after migration never restores an old legacy token; invalid envelope fails closed',async()=>{
 for(const f of [fixture({marker:uid(90)}),fixture({marker:uid(90),raw:'not-json'}),fixture({marker:uid(91),raw:env(uid(90))})]){
  assert.equal(await f.store.read(),null);assert.ok(!f.plain.has(L));assert.ok(!f.vault.has(S));
 }
});
test('old snapshot cannot restore after logout or newer login',async()=>{
 const f=fixture();const legacy=await f.store.read();
 await f.store.clear();await assert.rejects(f.store.confirmRestored(legacy),{code:'SESSION_STORAGE_UNAVAILABLE'});
 await f.store.persistVerified('other-fixture-token');
 const current=await f.store.read();await f.store.persistVerified('third-fixture-token');
 await assert.rejects(f.store.confirmRestored(current),{code:'SESSION_STORAGE_UNAVAILABLE'});
 assert.equal((await f.store.read()).token,'third-fixture-token');
});
test('logout invalidates marker before deletion; failed vault deletion blocks cold restore',async()=>{
 const f=fixture({legacy:null,marker:uid(90),raw:env(uid(90)),fail:{['vault:remove:'+S]:true}});
 await assert.rejects(f.store.clear(),{code:'SESSION_STORAGE_UNAVAILABLE'});
 assert.notEqual(f.plain.get(I),uid(90));assert.ok(f.vault.has(S));
 f.fail['vault:remove:'+S]=false;
 assert.equal(await f.make().read(),null);assert.equal(f.vault.size,0);
});
test('serialized competing persist and logout leave no recoverable token',async()=>{
 const f=fixture({legacy:null});await Promise.all([f.store.persistVerified('fixture-token'),f.store.clear()]);
 assert.equal(await f.make().read(),null);assert.equal(f.vault.size,0);assert.equal(f.plain.has(L),false);
});
test('logout attempts remote before token erasure and always purges even offline',async()=>{
 for(const online of [true,false]){
  const f=fixture({legacy:null,marker:uid(90),raw:env(uid(90))});
  const r=await finishSessionLogout({storage:f.storage,tokenStore:f.store,token:'fixture-token',revoke:async()=>{
   f.events.push('revoke');assert.notEqual(f.plain.get(I),uid(90));assert.ok(f.vault.has(S));if(!online)throw Error('offline');return true;
  }});
  assert.deepEqual(r,{localCleared:true,remoteRevocation:online?'confirmed':'unconfirmed'});
  assert.ok(f.events.indexOf('revoke')<f.events.indexOf('vault:remove:'+S));
  assert.equal(f.vault.size,0);assert.equal(f.plain.has(L),false);assert.ok(f.plain.has(I));
 }
});
test('purge tries both locations independently and preserves non-secret installation marker',async()=>{
 const f=fixture({marker:uid(90),raw:env(uid(90)),fail:{['vault:remove:'+S]:true}});
 f.plain.set('@afroeat_user','fixture-profile');f.plain.set('@afroeat_cart_v2','fixture-cart');
 await assert.rejects(clearSessionStorage(f.storage,f.store,{preserveRecovery:false}),/incomplet/);
 assert.ok(f.plain.has(I));assert.equal(f.plain.has('@afroeat_user'),false);assert.equal(f.plain.has('@afroeat_cart_v2'),false);assert.equal(f.plain.has(L),false);
});
test('Web defensive adapter purges only legacy plaintext, never reads/restores/persists JWT',async()=>{
 const f=fixture(), web=createWebSessionTokenStore(f.storage);
 await assert.rejects(web.read(),{code:'SESSION_STORAGE_UNAVAILABLE'});
 await assert.rejects(web.confirmRestored({source:'web',token:'fixture-token'}),{code:'SESSION_STORAGE_UNAVAILABLE'});
 await assert.rejects(web.persistVerified('web-fixture'),{code:'SESSION_STORAGE_UNAVAILABLE'});
 assert.equal(f.plain.get(L),'fixture-token');
 assert.equal(f.events.some(e=>e==='plain:get:'+L||e==='plain:set:'+L),false);
 await web.clear();
 assert.equal(f.plain.has(L),false);assert.equal(f.vault.size,0);
 const broken=fixture({fail:{['plain:silent-remove:'+L]:true}});
 await assert.rejects(createWebSessionTokenStore(broken.storage).clear(),{code:'SESSION_STORAGE_UNAVAILABLE'});
});
test('actual native wrapper uses official Expo APIs, options, and no plaintext fallback when unavailable',async()=>{
 const source=fs.readFileSync('services/sessionTokenStore.native.js','utf8');
 const compiled=babel.transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 const f=fixture();const calls=[];let available=true;
 const check=(name,args)=>{const o=args.at(-1);assert.deepEqual(o,{keychainService:'com.bkentreprise.afroeat.session.v2',keychainAccessible:77,requireAuthentication:false});calls.push(name);};
 const expo={WHEN_UNLOCKED_THIS_DEVICE_ONLY:77,isAvailableAsync:async()=>available,getItemAsync:async(...a)=>{check('get',a);return f.secure.getItem(a[0]);},setItemAsync:async(...a)=>{check('set',a);return f.secure.setItem(a[0],a[1]);},deleteItemAsync:async(...a)=>{check('delete',a);return f.secure.removeItem(a[0]);}};
 const mod={exports:{}};
 const req=n=>({'@react-native-async-storage/async-storage':f.storage,'expo-secure-store':expo,'expo-crypto':{randomUUID:()=>uid(123)},'./sessionTokenPolicy.cjs':require('../services/sessionTokenPolicy.cjs')})[n];
 new Function('require','module','exports',compiled)(req,mod,mod.exports);
 const store=mod.exports.default;available=false;await assert.rejects(store.read());assert.ok(f.plain.has(L));assert.deepEqual(calls,[]);
 available=true;await store.confirmRestored(await store.read());assert.ok(calls.includes('set'));assert.equal(f.plain.has(L),false);assert.ok(f.vault.has(S));
});
test('native logout API recognizes only the exact 204 backend contract',async()=>{
 const source=fs.readFileSync('services/authService.js','utf8');
 const compiled=babel.transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 let response={status:204};const calls=[];const mod={exports:{}};
 new Function('require','module','exports',compiled)(n=>({'./apiClient':{apiPost:async(...a)=>{calls.push(a);return response;}},'../constants/api':{API_ENDPOINTS:{auth:{logout:'/users/logout'}}}})[n],mod,mod.exports);
 assert.equal(await mod.exports.revokeNativeSession('fixture-token'),true);assert.deepEqual(calls[0],['/users/logout',{},'fixture-token',{timeout:5000,retries:0}]);
 response={status:200,success:true};assert.equal(await mod.exports.revokeNativeSession('fixture-token'),false);
});

test('explicit Web platform module cannot import native vault and unsupported fallback refuses persistence',async()=>{
 const web=fs.readFileSync('services/sessionTokenStore.web.js','utf8');const fallback=fs.readFileSync('services/sessionTokenStore.js','utf8');
 assert.doesNotMatch(web,/from ['"]expo-secure-store|from ['"]expo-crypto/);
 assert.match(web,/createWebSessionTokenStore\(AsyncStorage\)/);
 assert.doesNotMatch(fallback,/AsyncStorage|createWebSessionTokenStore/);
 const mod={exports:{}};const js=babel.transformSync(fallback,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 new Function('module','exports',js)(mod,mod.exports);
 await assert.rejects(mod.exports.default.persistVerified('fixture-token'));await assert.rejects(mod.exports.default.read());
});
