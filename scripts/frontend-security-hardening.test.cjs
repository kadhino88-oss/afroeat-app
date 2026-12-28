'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const babel = require('@babel/core');
const { redactClientError } = require('../services/clientErrorPrivacy.cjs');
const session = require('../services/sessionPolicy.js');
const tokenPolicy = require('../services/sessionTokenPolicy.cjs');

// Execute the real AuthProvider function and callbacks with controlled hook/storage
// adapters. No browser session, account, credentials, or remote HTTP is involved.
const authSource=fs.readFileSync('context/AuthContext.js','utf8');
const compiled=babel.transformSync(authSource,{configFile:false,babelrc:false,
  plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
const fakeUser={_id:'fixture-user',role:'admin',accountStatus:'approved',name:'Fixture'};
const serverUser={_id:'fixture-user',role:'client',accountStatus:'active',name:'Verified'};
function fixture(profile, {createTokenStore=null,revoke=async()=>false}={}) {
  const data=new Map([['@afroeat_user',JSON.stringify(fakeUser)],['@afroeat_token','fixture-token'],['@afroeat_selected_role','admin']]);
  const states=[];const refs=[];let si=0,ri=0;let effects=[];let onUnauthorized=null;
  const store={multiGet:async keys=>keys.map(k=>[k,data.get(k)||null]),multiSet:async entries=>entries.forEach(([k,v])=>data.set(k,v)),getAllKeys:async()=>[...data.keys()],multiRemove:async keys=>keys.forEach(k=>data.delete(k)),setItem:async(k,v)=>data.set(k,v),getItem:async k=>data.get(k)??null,removeItem:async k=>data.delete(k)};
  const vault=new Map();let sequence=0;
  const tokenStore = createTokenStore ? createTokenStore(store) : tokenPolicy.createNativeSessionTokenStore({
    storage:store,secure:{getItem:async k=>vault.get(k)??null,setItem:async(k,v)=>vault.set(k,v),removeItem:async k=>vault.delete(k)},
    createInstallationId:()=>`f0000000-0000-4000-8000-${(++sequence).toString(16).padStart(12,'0')}`,
  });
  const react={createContext:()=>({Provider:'Provider'}),createElement:(type,props)=>({type,props}),useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},useRef:initial=>{const i=ri++;if(!(i in refs))refs[i]={current:initial};return refs[i];},useMemo:fn=>fn(),useCallback:fn=>fn,useEffect:fn=>effects.push(fn)};
  const mod={exports:{}};
  const req=name=>({'react':react,'@react-native-async-storage/async-storage':store,'../services/apiClient':{setUnauthorizedHandler:h=>{onUnauthorized=h}},'../services/authService':{getMyProfile:profile,revokeNativeSession:revoke},'../services/sessionPolicy':session,'../services/serverRolePolicy.cjs':require('../services/serverRolePolicy.cjs'),'../services/sessionTokenStore':tokenStore})[name]||(()=>{throw Error('Unexpected dependency')})();
  new Function('require','module','exports','console',compiled)(req,mod,mod.exports,{log(){},warn(){},error(){}});
  const render=()=>{si=ri=0;effects=[];return mod.exports.AuthProvider({children:null}).props.value;};
  return {render,data,store,tokenStore,registerHandler:()=>{render();effects.at(-1)();return onUnauthorized;}};
}
test('cold start does not authorize cached admin until network profile verifies identity and role',async()=>{
  const pending=deferred();const f=fixture(()=>pending.promise);
  const run=f.render().refreshAuth();await Promise.resolve();await Promise.resolve();
  assert.equal(f.render().isAuthenticated,false);
  pending.resolve({user:serverUser});await run;
  const s=f.render();assert.equal(s.isAuthenticated,true);assert.equal(s.role,'client');
  assert.equal(s.user.role,'client');
});
test('rejected, offline and malformed profiles never restore cached authorization',async()=>{
  for(const profile of [async()=>{throw Object.assign(new Error('fixture invalid'),{status:401});},async()=>{throw new Error('fixture offline');},async()=>({user:{}})]){
    const f=fixture(profile);await f.render().refreshAuth();assert.equal(f.render().isAuthenticated,false);assert.equal(f.render().token,null);
  }
});
test('storage error cannot leave session active, and old 401 cannot sign out a new session',async()=>{
  const f=fixture(async()=>({user:serverUser}));await f.render().refreshAuth();
  assert.equal(f.render().isAuthenticated,true);const handler=f.registerHandler();
  handler('old-token');assert.equal(f.render().isAuthenticated,true);
  f.store.multiRemove=async()=>{throw new Error('fixture disk blocked');};
  f.store.removeItem=async()=>{throw new Error('fixture disk blocked');};
  const result=f.render().logout();
  assert.equal(f.render().isAuthenticated,false);assert.equal(await result,false);
  assert.equal(f.render().token,null);
});
test('failed batch deletion retries individual removals, reports unrecoverable failure',async()=>{
  const removed=[];
  const storage={getAllKeys:async()=>[],multiRemove:async()=>{throw Error('batch');},removeItem:async k=>removed.push(k)};
  await session.clearAppStorage(storage);assert.deepEqual(removed,session.FALLBACK_SESSION_KEYS);
  storage.removeItem=async()=>{throw Error('disk');};
  await assert.rejects(session.clearAppStorage(storage),/batch/);
});
test('telemetry never sends free-text or arbitrary stacks, dynamic IDs or queries',()=>{
  const sentinel='PERSONAL_TEST_ONLY_ABC';const token='SECRET_TEST_ONLY_ABC';
  const r=redactClientError({name:sentinel,message:token,path:'/admin/users/'+sentinel+'?token='+token,
   stack:'Error '+token+'\n at '+sentinel+' (https://other.invalid/p?token='+token+')\n at fn (https://site.test/_expo/static/js/web/main-0123456789abcdef0123456789abcdef.js:12:34)'});
  assert.deepEqual(r,{message:'Error',path:'/admin',stack:'main-0123456789abcdef0123456789abcdef.js:12:34'});
  assert.doesNotMatch(JSON.stringify(r),/PERSONAL_TEST_ONLY|SECRET_TEST_ONLY|other\.invalid|site\.test/);
  assert.deepEqual(redactClientError({name:'TypeError',path:'/unlisted-id',stack:'raw'}),{message:'TypeError',path:'/',stack:''});
});

test('actual web checkout never redirects to non-Stripe responses',async()=>{
  const source=fs.readFileSync('services/stripeService.web.js','utf8');
  const js=babel.transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
  const redirects=[];let url='https://invalid.example/billing';
  const fakeWindow={location:{origin:'https://fixture.example',assign:v=>redirects.push(v)}};
  const mod={exports:{}};
  const req=name=>({'react':{useState:()=>[false,()=>{}]},'./apiClient':{apiPost:async()=>({url})},'../constants/api':{API_ENDPOINTS:{payments:{checkout:'/fixture'}}},'./inputGuards':require('../services/inputGuards')})[name];
  new Function('require','module','exports','window',js)(req,mod,mod.exports,fakeWindow);
  for(const bad of ['https://invalid.example/p','https://checkout.stripe.com.invalid.example/p','https://checkout.stripe.com@invalid.example/p','javascript:ignored']){
    url=bad;const result=await mod.exports.useAfroeatPayment().pay({orderId:'fixture-order',token:'fixture-token'});assert.equal(result.success,false);
  }
  assert.deepEqual(redirects,[]);
  url='https://checkout.stripe.com/c/pay/fixture';const positive=await mod.exports.useAfroeatPayment().pay({orderId:'fixture-order',token:'fixture-token'});
  assert.deepEqual(positive,{success:true,redirecting:true});assert.deepEqual(redirects,[url]);
});
test('public and admin contact links reject untrusted schemes, credentials and recipient changes',()=>{
 const {safeExternalWebUrl,safeTelUrl,sanitizeEmail}=require('../services/inputGuards');
 assert.equal(safeExternalWebUrl('https://restaurant.example/menu'),'https://restaurant.example/menu');
 for(const u of ['javascript:ignored','data:text/html,x','https://known.example@invalid.example','https://known.example\\invalid.example','https://known.example\r\nother']) assert.equal(safeExternalWebUrl(u),'',u);
 assert.equal(safeTelUrl('+41 (22) 123-45-67'),'tel:+41221234567');assert.equal(safeTelUrl('+41;ext=3'),'');
 assert.equal(sanitizeEmail('name+tag@restaurant.example'),'name+tag@restaurant.example');
 assert.equal(sanitizeEmail('name@restaurant.example?bcc=other'),'');
 const admin=fs.readFileSync('app/admin/partner-applications.js','utf8');
 assert.match(admin,/if \(safe\) Linking\.openURL\(safe\)/);
});

test('cached identity excludes profile PII and unknown fields',async()=>{
 const f=fixture(async()=>({user:{...serverUser,email:'private-fixture@example.invalid',phone:'5550000',address:'private-fixture-address'}}));
 await f.render().refreshAuth();assert.deepEqual(JSON.parse(f.data.get('@afroeat_user')),{_id:'fixture-user'});
 assert.equal(f.render().user.email,'private-fixture@example.invalid');
 assert.deepEqual(JSON.parse(session.serializeCachedIdentity({_id:'fixture-id',password:'never-cache',role:'admin'})),{_id:'fixture-id'});
});

test('actual JSON-LD renderer cannot terminate its script via untrusted text',()=>{
 const source=fs.readFileSync('components/JsonLd.web.js','utf8');
 const js=babel.transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 const React=require('react');const mod={exports:{}};
 new Function('require','module','exports',js)(()=>React,mod,mod.exports);
 const marker='</script><img src=x data-fixture="XSS">';
 const html=require('react-dom/server').renderToStaticMarkup(React.createElement(mod.exports.default,{data:{name:marker}}));
 assert.equal((html.match(/<\/script>/g)||[]).length,1);
 assert.doesNotMatch(html,/<img/);assert.match(html,/\\u003c/);
});

const nativeFixture=(profile,revoke=async()=>true)=>{
 const vault=new Map();let next=0;
 const f=fixture(profile,{revoke,createTokenStore:storage=>tokenPolicy.createNativeSessionTokenStore({
  storage,secure:{getItem:async k=>vault.get(k)??null,setItem:async(k,v)=>vault.set(k,v),removeItem:async k=>vault.delete(k)},
  createInstallationId:()=>`f0000000-0000-4000-8000-${(++next).toString(16).padStart(12,'0')}`,
 })});
 return {...f,vault};
};
test('actual AuthProvider native migration waits for validated profile and vault readback',async()=>{
 const pending=deferred();const f=nativeFixture(()=>pending.promise);
 const restoring=f.render().refreshAuth();
 await new Promise(r=>setImmediate(r));
 assert.equal(f.render().isAuthenticated,false);assert.equal(f.vault.size,0);assert.equal(f.data.get(tokenPolicy.LEGACY_TOKEN_KEY),'fixture-token');
 pending.resolve({user:serverUser});await restoring;
 assert.equal(f.render().isAuthenticated,true);assert.equal(f.vault.size,1);assert.equal(f.data.has(tokenPolicy.LEGACY_TOKEN_KEY),false);
});
test('actual AuthProvider offline native hydration keeps legacy candidate but never grants access',async()=>{
 const f=nativeFixture(async()=>{throw Error('fixture offline');});await f.render().refreshAuth();
 assert.equal(f.render().isAuthenticated,false);assert.equal(f.vault.size,0);assert.ok(f.data.has(tokenPolicy.LEGACY_TOKEN_KEY));
});
test('actual native logout resets state at once, invalidates marker before 204/503 and serializes relogin',async()=>{
 for(const online of [true,false]){
  const pending=deferred();let calls=0;
  const f=nativeFixture(async()=>({user:serverUser}),async()=>{calls++;return pending.promise;});
  await f.render().refreshAuth();const marker=f.data.get(tokenPolicy.INSTALLATION_KEY);
  const signout=f.render().logout();assert.equal(f.render().isAuthenticated,false);
  await new Promise(r=>setImmediate(r));assert.equal(calls,1);assert.notEqual(f.data.get(tokenPolicy.INSTALLATION_KEY),marker);
  assert.ok(f.vault.size===1); // remote attempted before erasing old vault
  const login=f.render().login(serverUser,'fixture-new-token');assert.equal(f.render().isAuthenticated,false);
  pending.resolve(online);assert.equal(await signout,online);
  const outcome=f.render().lastLogoutResult;
  assert.deepEqual(outcome,{localCleared:true,remoteRevocation:online?'confirmed':'unconfirmed'});
  assert.equal(await login,true);
  assert.equal((await f.tokenStore.read()).token,'fixture-new-token');
  assert.equal(f.data.has(tokenPolicy.LEGACY_TOKEN_KEY),false);
 }
});

test('native cached id-only session never grants unknown, missing or legacy server role; invalid token purged',async()=>{
 for(const role of [undefined,null,'','unknown','driver','customer','ops','CLIENT',' client ']){
   const f=nativeFixture(async()=>({user:{...serverUser,role}}));
   f.data.set('@afroeat_user',JSON.stringify({_id:serverUser._id}));
   await f.render().refreshAuth();const state=f.render();
   assert.equal(state.isAuthenticated,false);assert.equal(state.user,null);assert.equal(state.token,null);
   assert.equal(state.sessionError,'AUTH_INVALID_SERVER_ROLE');assert.equal(f.vault.size,0);
   assert.equal(f.data.has(tokenPolicy.LEGACY_TOKEN_KEY),false);
 }
});
test('native id-only cached identity restores all canonical server roles and never trusts cached role',async()=>{
 for(const role of ['client','restaurant','livreur','admin']){
   const f=nativeFixture(async()=>({user:{...serverUser,role,accountStatus:'approved'}}));
   f.data.set('@afroeat_user',JSON.stringify({_id:serverUser._id}));
   await f.render().refreshAuth();assert.equal(f.render().isAuthenticated,true);assert.equal(f.render().role,role);
 }
});
test('native login verifies response from /me rather than supplied role; native profile refetch locks malformed server session',async()=>{
 const f=nativeFixture(async()=>({user:serverUser}));
 assert.equal(await f.render().login({...serverUser,role:'admin'},'fixture-token-new'),false);
 assert.equal(f.render().isAuthenticated,false);assert.equal(f.render().sessionError,'AUTH_INVALID_SERVER_ROLE');
 let remote=serverUser;const g=nativeFixture(async()=>({user:remote}));
 assert.equal(await g.render().login(serverUser,'fixture-token-new'),true);
 assert.equal(await g.render().updateUser({...serverUser,role:'admin'}),true);
 assert.equal(g.render().role,'client');
 remote={...serverUser,role:'unknown'};
 assert.equal(await g.render().updateUser(),false);
 assert.equal(g.render().isAuthenticated,false);assert.equal(g.render().sessionError,'AUTH_INVALID_SERVER_ROLE');
});
test('actual authService rejects malformed server identity for login, profile and profile edit',async()=>{
 const source=fs.readFileSync('services/authService.js','utf8');
 const js=babel.transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 let response;
 const api=async()=>response;
 const mod={exports:{}};
 const req=n=>({'./apiClient':{apiGet:api,apiPost:api,apiPut:api},'../constants/api':{API_ENDPOINTS:{auth:{login:'/login',me:'/me',loginTwoFactor:'/2fa'}}},'./serverRolePolicy.cjs':require('../services/serverRolePolicy.cjs')})[n];
 new Function('require','module','exports',js)(req,mod,mod.exports);
 const {getMyProfile,updateMyProfile}=mod.exports;
 const login=Object.keys(mod.exports).find(k=>k==='loginUser'||k==='login');
 for(const role of [undefined,'','bad','driver','CLIENT']){
  response={user:{_id:'fixture-user',role},token:'fixture-token'};
  await assert.rejects(getMyProfile('fixture-token'),{code:'AUTH_INVALID_SERVER_ROLE'});
  await assert.rejects(updateMyProfile({name:'Example'},'fixture-token'),{code:'AUTH_INVALID_SERVER_ROLE'});
  assert.ok(login);await assert.rejects(mod.exports[login]({email:'fixture@example.invalid',password:'fixture-password',role:'client'}),{code:'AUTH_INVALID_SERVER_ROLE'});
 }
 response={user:{_id:'fixture-user',role:'client'},token:'fixture-token'};
 assert.equal((await getMyProfile('fixture-token')).user.role,'client');
});
