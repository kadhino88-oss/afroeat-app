'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {createGateway,getConfig,SESSION,CHALLENGE,CSRF}=require('../server/webSessionGateway.cjs');
const {createTransport}=require('../services/webSessionTransport.cjs');
const APP='https://afroeat-app-recipe.vercel.app', ADMIN='https://afroeat-admin-recipe.vercel.app';
const id='a'.repeat(24);
const fakeJWT=(role,purpose='session')=>[
 Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),
 Buffer.from(JSON.stringify({id,role,purpose,exp:Math.floor(Date.now()/1000)+600})).toString('base64url'),
 'syntheticSignature0000000000000000000000'
].join('.');
const viewer={_id:id,role:'client',name:'Recette',password:'never return'};
const fakeSession=fakeJWT('client'), fakeAdmin=fakeJWT('admin'), fakeChallenge=fakeJWT('admin','2fa');
const json=(data,status=200)=>Response.json(data,{status});
function fixture({origin=APP,multi=false}={}) {
 const jar=new Map(), calls=[], observed=[], revoked=new Set(), state={logoutFails:false,profileOverride:null,loginOverride:null};
 const conf=getConfig(multi?{AFROEAT_BFF_MODE:'TEST',AFROEAT_BFF_SITE_ORIGINS:APP+','+ADMIN}:{AFROEAT_BFF_MODE:'TEST',AFROEAT_BFF_SITE_ORIGIN:origin},origin);
 const gateway=createGateway({config:conf,fetchUpstream:async(url,opts)=>{
  const path=new URL(url).pathname.slice(4), auth=opts.headers.get('authorization');
  const bearer=auth?.slice(7); const body=opts.body?JSON.parse(opts.body):undefined;
  calls.push({path,method:opts.method,bearer,origin:opts.headers.get('origin'),body,idempotency:opts.headers.get('idempotency-key')});
  assert.ok(url.startsWith('https://afroeat-api-test.vercel.app/api/'));
  assert.equal(opts.redirect,'error');
  if(path==='/users/login') {
   if(state.loginGate) await state.loginGate;
   if(body.password==='wrong') return json({message:'leaked '+fakeSession,token:fakeSession},401);
   if(body.role==='admin') return json({requires2FA:true,challengeToken:fakeChallenge});
   return json({token:fakeSession,user:state.loginOverride||viewer,refreshToken:'fake-secret'});
  }
  if(path==='/users/login/2fa') {
   if(state.mfaGate) await state.mfaGate;
   if(body.challengeToken!==fakeChallenge||body.code!=='123456') return json({code:'CODE_INVALID',message:fakeChallenge},401);
   return json({token:fakeAdmin,user:{...viewer,role:'admin'}});
  }
  if(path==='/users/register') {if(state.registerGate) await state.registerGate;return json({token:fakeSession,user:viewer},201);}
  if(path==='/users/logout') {
   if(state.logoutFails) throw Error('fixture error '+fakeSession);
   revoked.add(bearer);return new Response(null,{status:204});
  }
  if(path==='/restaurants') return json({items:[{name:'Recette'}]});
  if(!bearer||revoked.has(bearer)) return json({message:fakeSession},401);
  if(path==='/payments/cards') return state.cardResponse ? json(state.cardResponse.body,state.cardResponse.status) : json({success:true,cards:[],defaultPaymentMethod:null});
  if(path==='/payments/cards/setup-session') return state.cardSetupResponse ? json(state.cardSetupResponse.body,state.cardSetupResponse.status) : json({success:true,url:'https://checkout.stripe.com/c/pay/cs_fixture'});
  if(path==='/users/me') return json({user:state.profileOverride||(bearer===fakeAdmin?{...viewer,role:'admin'}:viewer)});
  if(path==='/orders') return json({items:[],token:bearer,nested:{authorization:bearer,echo:'hidden '+bearer}});
  if(path==='/admin/dashboard'&&bearer!==fakeAdmin) return json({message:'private'},403);
  if(state.activationError&&path==='/admin/restaurants/'+id+'/activate-commercial')return json({code:state.activationError,message:'private '+fakeAdmin},409);
  return json({success:true});
 }});
 async function fetcher(relative,opts={}) {
  const headers=new Headers(opts.headers);
  headers.set('cookie',Array.from(jar).map(([k,v])=>k+'='+v).join('; '));
  headers.set('Sec-Fetch-Site','same-origin');
  if(opts.method!=='GET') headers.set('Origin',origin);
  const res=await gateway(new Request(origin+relative,{...opts,headers}));
  for(const entry of res.headers.getSetCookie()) {
   assert.match(entry,/; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Lax$/);
   assert.doesNotMatch(entry,/Domain=/i);
   const [pair]=entry.split(';'), i=pair.indexOf('=');
   if(entry.includes('Max-Age=0;')) jar.delete(pair.slice(0,i));
   else jar.set(pair.slice(0,i),pair.slice(i+1));
  }
  observed.push({res:res.clone(),opts,relative});
  return res;
 }
 const transport=createTransport({fetcher,randomUUID:()=> 'local-capability-not-a-credential'});
 const raw=({method='GET',route='/restaurants',headers={},body,query=''})=>gateway(new Request(origin+'/api/web-session?route='+encodeURIComponent(route)+query,{method,headers:{
  'X-Afroeat-Web':'1',Cookie:Array.from(jar).map(([k,v])=>k+'='+v).join('; '),
  ...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...headers
 },body:body===undefined?undefined:JSON.stringify(body)}));
 return {transport,jar,calls,observed,state,raw,revoked,gateway};
}
const login=t=>t.request('POST','/users/login',{body:{role:'client',email:'fixture@example.invalid',password:'fixture-pass'}});
test('configuration explicit only, TEST and LIVE fixed upstream, cannot target other hosts',()=>{
 assert.throws(()=>getConfig({}));
 assert.throws(()=>getConfig({AFROEAT_BFF_MODE:'TEST',AFROEAT_BFF_SITE_ORIGIN:'https://afroeat-app.vercel.app'}));
 assert.throws(()=>getConfig({AFROEAT_BFF_MODE:'LIVE',AFROEAT_BFF_SITE_ORIGIN:APP}));
 assert.equal(getConfig({AFROEAT_BFF_MODE:'LIVE',AFROEAT_BFF_SITE_ORIGIN:'https://afroeat-app.vercel.app'}).base,'https://afroeat-api-staging.vercel.app/api');
});
test('guest catalog, actual login, JSON never contains JWT, then profile and authenticated GET',async()=>{
 const f=fixture();
 assert.equal(await f.transport.hydrate(),null);
 assert.equal((await f.transport.request('GET','/restaurants')).items.length,1);
 const result=await login(f.transport);
 assert.equal(result.token,'web-ui:local-capability-not-a-credential');
 assert.equal(f.jar.get(SESSION),fakeSession);
 assert.notEqual(f.jar.get(CSRF),result.token);
 assert.equal(result.user.password,undefined);
 const profile=await f.transport.request('GET','/users/me',{token:result.token});
 assert.equal(profile.user._id,id);
 const orders=await f.transport.request('GET','/orders',{token:result.token});
 assert.equal(orders.token,undefined);
 assert.equal(orders.nested.echo,'[redacted]');
 for(const item of f.observed) {
  assert.equal(item.opts.credentials,'same-origin');
  assert.equal(item.opts.headers.Authorization,undefined);
  assert.equal(item.relative.includes(fakeSession),false);
  assert.equal((await item.res.text()).includes(fakeSession),false);
 }
 assert.equal(f.calls.at(-1).bearer,fakeSession);
});
test('reload verifies backend user; forged local capability never authenticated',async()=>{
 const f=fixture(); await login(f.transport);
 const newClient=createTransport({fetcher:async(relative,opts)=>{
  const headers=new Headers(opts.headers);headers.set('cookie',Array.from(f.jar).map(([k,v])=>k+'='+v).join('; '));
  if(opts.method!=='GET')headers.set('Origin',APP);
  return f.gateway(new Request(APP+relative,{...opts,headers}));
 }});
 const restored=await newClient.hydrate();assert.equal(restored.user._id,id);
 assert.notEqual(restored.token,fakeSession);
 await assert.rejects(newClient.request('GET','/orders',{token:'fake-bearer'}),{status:401});
});
test('MFA challenge secret in cookie only, final session only after correct code',async()=>{
 const f=fixture({origin:ADMIN});
 const result=await f.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture-pass'}});
 assert.equal(result.requires2FA,true);assert.equal(result.challengeToken,'web-mfa-pending');
 assert.equal(f.jar.get(CHALLENGE),fakeChallenge);assert.equal(f.jar.has(SESSION),false);
 await assert.rejects(f.transport.request('POST','/users/login/2fa',{body:{challengeToken:'web-mfa-pending',code:'xxxx'}}),{status:401});
 const verified=await f.transport.request('POST','/users/login/2fa',{body:{challengeToken:result.challengeToken,code:'123456'}});
 assert.equal(verified.user.role,'admin'); assert.equal(f.jar.get(SESSION),fakeAdmin);assert.equal(f.jar.has(CHALLENGE),false);
 assert.equal(f.calls.at(-1).body.challengeToken,fakeChallenge);
 for(const obs of f.observed){assert.equal((await obs.res.text()).includes(fakeChallenge),false);assert.equal((obs.opts.body||'').includes(fakeChallenge),false);}
});
test('public host rejects admin login, protected routes absent cookie, non-allowlisted endpoints',async()=>{
 const f=fixture();
 await assert.rejects(f.transport.request('POST','/users/login',{body:{role:'admin',password:'fixture'}}),{status:403});
 assert.equal((await f.raw({route:'/orders'})).status,401);
 assert.equal((await f.raw({route:'/admin/dashboard'})).status,404);
 for(const route of ['/payments/webhook','/payments/connect/retry-payouts','/unknown','//evil.invalid','/../users/me','/users/%2e%2e/orders']) assert.ok([400,404].includes((await f.raw({route})).status));
 assert.equal((await f.raw({route:'/restaurants',query:'&route=/users/me'})).status,400);
 assert.equal(f.calls.length,0);
});
test('Origin/CSRF missing or mismatched, cross-site, injected auth header denied before upstream',async()=>{
 const f=fixture();const signed=await login(f.transport);
 const before=f.calls.length;
 const headers={'X-Afroeat-Session':'1'};
 for(const more of [{Origin:'https://evil.invalid'},{Origin:'null'},{'Sec-Fetch-Site':'cross-site'},{'X-Afroeat-CSRF':'0'.repeat(64)},{Authorization:'Bearer attacker'}]) {
  assert.equal((await f.raw({method:'POST',route:'/orders',body:{},headers:{...headers,...more}})).status,403);
 }
 assert.equal((await f.raw({route:'/orders',headers})).status,403);
 assert.equal(f.calls.length,before);
 await f.transport.request('POST','/orders',{token:signed.token,body:{fixture:true},headers:{'Idempotency-Key':'fixture-unique'}});
 assert.equal(f.calls.at(-1).idempotency,'fixture-unique');
});
test('logout backend revocation confirmed, cookies expired, stale bearer refused',async()=>{
 const f=fixture(); const result=await login(f.transport);
 assert.equal(await f.transport.logout(),true);
 assert.ok(f.revoked.has(fakeSession));assert.equal(f.jar.has(SESSION),false);assert.equal(f.jar.has(CHALLENGE),false);
 await assert.rejects(f.transport.request('GET','/orders',{token:result.token}),{status:401});
 assert.equal(await f.transport.hydrate(),null);
});
test('logout upstream network refusal expires cookies and reports false, no token error reflection',async()=>{
 const f=fixture(); await login(f.transport);f.state.logoutFails=true;
 assert.equal(await f.transport.logout(),false);assert.equal(f.jar.has(SESSION),false);
 assert.equal((await f.observed.at(-1).res.text()).includes(fakeSession),false);
});
test('error response discards tokens and backend message; no external URL or auth header',async()=>{
 const f=fixture();
 await assert.rejects(f.transport.request('POST','/users/login',{body:{role:'client',password:'wrong'}}),e=>e.status===401&&!e.message.includes(fakeSession)&&!JSON.stringify(e.data).includes(fakeSession));
 await assert.rejects(f.transport.request('GET','https://evil.invalid/orders'),/non autorisé/);
 assert.equal(f.calls.length,1);
});
test('session binding prevents swapped CSRF cookie and stale tab from acting',async()=>{
 const f=fixture();await login(f.transport);
 const old=f.jar.get(CSRF);
 f.jar.set(CSRF,'1'.repeat(64));
 const before=f.calls.length;
 assert.equal((await f.raw({route:'/orders',headers:{'X-Afroeat-Session':'1','X-Afroeat-CSRF':'1'.repeat(64)}})).status,403);
 assert.equal(f.calls.length,before);f.jar.set(CSRF,old);
 assert.equal((await f.raw({route:'/restaurants',headers:{Cookie:SESSION+'='+fakeSession+'; '+SESSION+'='+fakeAdmin}})).status,400);
});
test('actual standalone Vercel handler default fails closed, no environment variables required',async()=>{
 const mod=await import('../api/web-session.mjs');
 const r=await mod.default.fetch(new Request(APP+'/api/web-session?route=/restaurants'));
 assert.equal(r.status,503);assert.equal((await r.json()).code,'BFF_DISABLED');
});
test('native entry remains untouched and web context never persists bearer/capability',()=>{
 const fs=require('node:fs'), path=require('node:path');
 const src=fs.readFileSync(path.join(__dirname,'../context/AuthContext.web.js'),'utf8');
 assert.match(src,/multiRemove\(\[STORAGE_KEYS.token, STORAGE_KEYS.user\]\)/);
 assert.doesNotMatch(src,/\[STORAGE_KEYS.token,\s*(safeToken|capability|token)\]/);
 assert.match(src,/webSessionTransport.hydrate\(\)/);
 assert.match(src,/getMyProfile\(capability\)/);
});

test('actual Web AuthProvider with synthetic gateway purges cached role before restoring and never writes bearer',async()=>{
 const f=fixture();const signed=await login(f.transport);
 const babel=require('@babel/core'), fs=require('node:fs'),path=require('node:path');
 const src=fs.readFileSync(path.join(__dirname,'../context/AuthContext.web.js'),'utf8');
 const compiled=babel.transformSync(src,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const legacy='fixture-legacy-bearer';
 const data=new Map([['@afroeat_user',JSON.stringify({_id:id,role:'admin'})],['@afroeat_token',legacy]]);
 const writes=[];
 const store={
  getAllKeys:async()=>[...data.keys()],multiRemove:async keys=>keys.forEach(k=>data.delete(k)),
  getItem:async k=>{assert.notEqual(k,'@afroeat_token');return data.get(k)??null;},
  setItem:async(k,v)=>{writes.push([k,v]);data.set(k,v);},
  removeItem:async k=>data.delete(k)
 };
 let states=[],refs=[],si=0,ri=0,effects=[];
 const react={createContext:()=>({Provider:'Provider'}),createElement:(type,props)=>({type,props}),
  useState:initial=>{const i=si++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},
  useRef:initial=>{const i=ri++;if(!(i in refs))refs[i]={current:initial};return refs[i];},useMemo:fn=>fn(),useCallback:fn=>fn,useEffect:fn=>effects.push(fn)};
 const mod={exports:{}};
 const req=name=>({'react':react,'@react-native-async-storage/async-storage':store,
  '../services/apiClient':{webSessionTransport:f.transport,setUnauthorizedHandler:f.transport.setUnauthorizedHandler},
  '../services/authService':{getMyProfile:capability=>f.transport.request('GET','/users/me',{token:capability})},
  '../services/sessionPolicy':require('../services/sessionPolicy.js'),'../services/serverRolePolicy.cjs':require('../services/serverRolePolicy.cjs')})[name];
 new Function('require','module','exports','console',compiled)(req,mod,mod.exports,{log(){},warn(){},error(){}});
 const render=()=>{si=ri=0;effects=[];return mod.exports.AuthProvider({children:null}).props.value;};
 assert.equal(render().isAuthenticated,false);
 await render().refreshAuth();let val=render();
 assert.equal(val.isAuthenticated,true);assert.equal(val.role,'client');
 assert.equal(data.has('@afroeat_token'),false);assert.equal(data.has('@afroeat_user'),false);
 assert.notEqual(val.token,fakeSession);
 assert.equal(writes.some(([k,v])=>k==='@afroeat_token'||v===legacy||v===fakeSession||v===signed.token),false);
 f.state.profileOverride={...viewer,role:'unknown'};
 assert.equal(await val.updateUser(),false);assert.equal(render().isAuthenticated,false);
 assert.equal(render().sessionError,'AUTH_INVALID_SERVER_ROLE');assert.equal(f.transport.token(),null);
 f.state.profileOverride=null;await login(f.transport);await render().refreshAuth();
 assert.equal(render().isAuthenticated,true);assert.equal(render().sessionError,null);
 f.state.profileOverride={...viewer,role:undefined};await render().refreshAuth();
 assert.equal(render().isAuthenticated,false);assert.equal(render().sessionError,'AUTH_INVALID_SERVER_ROLE');
 f.state.profileOverride=null;await login(f.transport);await render().refreshAuth();val=render();
 assert.equal(await val.logout(),true);assert.equal(render().isAuthenticated,false);
 assert.ok(f.revoked.has(fakeSession));assert.equal(data.has('@afroeat_web_logout_pending'),false);
});

test('saved cards: authenticated BFF preserves relink status and fixed card error codes, never upstream detail', async()=>{
 const f=fixture();const auth=await login(f.transport);
 f.state.cardResponse={status:200,body:{success:true,cards:[],defaultPaymentMethod:null,cardSetupStatus:'relink_required'}};
 const list=await f.transport.request('GET','/payments/cards',{token:auth.token});
 assert.equal(list.cardSetupStatus,'relink_required');assert.deepEqual(list.cards,[]);
 assert.equal(f.calls.at(-1).bearer,fakeSession);
 const setup=await f.transport.request('POST','/payments/cards/setup-session',{token:auth.token,body:{consentAccepted:true,returnUrl:APP}});
 assert.equal(setup.url,'https://checkout.stripe.com/c/pay/cs_fixture');assert.equal(f.calls.at(-1).body.consentAccepted,true);
 f.state.cardSetupResponse={status:409,body:{code:'CARD_CUSTOMER_UNVERIFIED',message:'private '+fakeSession,secret:'cus_private'}};
 await assert.rejects(f.transport.request('POST','/payments/cards/setup-session',{token:auth.token,body:{consentAccepted:true,returnUrl:APP}}),e=>e.code==='CARD_CUSTOMER_UNVERIFIED'&&e.status===409&&!String(e.message).includes(fakeSession));
 assert.doesNotMatch(await f.observed.at(-1).res.text(),/cus_private|private|syntheticSignature/);
 f.state.cardResponse={status:503,body:{code:'CARD_SETUP_UNAVAILABLE',message:'private'}};
 await assert.rejects(f.transport.request('GET','/payments/cards',{token:auth.token}),e=>e.code==='CARD_SETUP_UNAVAILABLE'&&e.status===503);
});

test('web gateway rejects unknown/missing role and transport clears capability rather than becoming generic guest',async()=>{
 for(const role of ['',undefined,'CUSTOMER','ops','driver','unknown']){
  const f=fixture();f.state.loginOverride={...viewer,role};
  await assert.rejects(login(f.transport),{code:'AUTH_INVALID_SERVER_ROLE'});assert.equal(f.transport.token(),null);
  const g=fixture();await login(g.transport);g.state.profileOverride={...viewer,role};
  await assert.rejects(g.transport.hydrate(),{code:'AUTH_INVALID_SERVER_ROLE'});assert.equal(g.transport.token(),null);
  assert.equal((await g.transport.request('GET','/restaurants')).items.length,1);
 }
});
test('web local capability never issued by raw malformed auth reply and /me role mismatch resets',async()=>{
 let role='unknown';const fetcher=async (relative,opts)=>{
 const route=new URL('https://fixture.invalid'+relative).searchParams.get('route');
 if(route==='/session/csrf')return Response.json({csrf:'1'.repeat(64)});
 return Response.json({sessionAuthenticated:true,user:{_id:id,role}}, {headers:{'X-Afroeat-CSRF':'2'.repeat(64)}});
 };
 const t=createTransport({fetcher,randomUUID:()=> 'fixture'});
 await assert.rejects(login(t),{code:'AUTH_INVALID_SERVER_ROLE'});assert.equal(t.token(),null);
 role='restaurant';const result=await login(t);assert.equal(result.user.role,'restaurant');assert.match(t.token(),/^web-ui:/);
 role='';await assert.rejects(t.request('GET','/users/me',{token:t.token()}),{code:'AUTH_INVALID_SERVER_ROLE'});assert.equal(t.token(),null);
});

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGOsNBdmYGBgYmBgYGBgAAAJtADH5zIf6QAAAABJRU5ErkJggg==','base64');
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDhqKKK8U+gP//Z','base64');
const webp = Buffer.from('UklGRjgAAABXRUJQVlA4ICwAAADwAQCdASoCAAIAAUAmJaACdLoB+AAETAAA/vS+7/tyZecEf/JTX+NuOwAAAA==','base64');
const validProfileData=(type,buf)=>`data:${type};base64,${buf.toString('base64')}`;
test('private profile avatar and actual registration date survive authenticated GET and PUT /users/me, and login',async()=>{
 const f=fixture(), createdAt='2025-07-01T12:00:00.000Z';
 const avatar=validProfileData('image/png',png);
 f.state.loginOverride={...viewer,createdAt,profileImage:avatar,profileAvatarData:'never return',stripeCustomerId:'never return'};
 const loginResult=await login(f.transport);
 assert.equal(loginResult.user.createdAt,createdAt);assert.equal(loginResult.user.profileImage,avatar);
 assert.equal(loginResult.user.profileAvatarData,undefined);assert.equal(loginResult.user.stripeCustomerId,undefined);
 for(const [type,img] of [['image/jpeg',jpg],['image/png',png],['image/webp',webp]]){
  const image=validProfileData(type,img);f.state.profileOverride={...viewer,createdAt,profileImage:image,profileAvatarData:'never return',password:'private',token:fakeSession};
  const profile=await f.transport.request('GET','/users/me',{token:loginResult.token});
  assert.equal(profile.user.createdAt,createdAt);assert.equal(profile.user.profileImage,image);assert.equal(profile.user.profileAvatarData,undefined);assert.equal(profile.user.password,undefined);assert.equal(profile.user.token,undefined);
  const update=await f.transport.request('PUT','/users/me',{token:loginResult.token,body:{name:'Fixture',avatarDataUrl:image}});assert.equal(update.user.profileImage,image);assert.equal(update.user.createdAt,createdAt);assert.equal(update.user.profileAvatarData,undefined);
  assert.match(f.observed.at(-1).res.headers.get('cache-control'),/no-store/);
 }
});
test('profile safely removes invalid date, spoofed or oversized data image, and hostile legacy URLs',async()=>{
 const f=fixture(),auth=await login(f.transport);
 const badDates=[null,undefined,'2025-02-30T00:00:00.000Z','2025-01-01T25:00:00.000Z','bad','2025-01-01',123,{},'2025-01-01T00:00:00.000Z<script>'];
 const badImages=[null,undefined,'',{},'data:image/svg+xml;base64,PHN2Zy8+','data:image/png;base64,iVBORw0KGgo=', 'data:image/jpeg;base64,'+png.toString('base64'),'data:image/png;base64,'+'A'.repeat(350000),'data:image/png;base64,'+png.toString('base64')+'\n','javascript:alert(1)','https://evil.invalid/a.png','http://afroeat-app-recipe.vercel.app/a.png',APP+'/a.svg',APP+'/a.png?token=private',APP+'/a.png#x','https://user@afroeat-app-recipe.vercel.app/a.png','https://afroeat-api-staging.vercel.app/api/images/'+id];
 for(const createdAt of badDates){f.state.profileOverride={...viewer,createdAt,profileImage:''};const me=await f.transport.request('GET','/users/me',{token:auth.token});assert.equal(me.user.createdAt,null);}
 for(const profileImage of badImages){f.state.profileOverride={...viewer,createdAt:null,profileImage};const me=await f.transport.request('GET','/users/me',{token:auth.token});assert.equal(me.user.profileImage,'');}
 for(const profileImage of [APP+'/assets/avatar.jpg','https://afroeat-api-test.vercel.app/api/images/'+id]){f.state.profileOverride={...viewer,createdAt:'2025-07-01T12:00:00Z',profileImage};const me=await f.transport.request('GET','/users/me',{token:auth.token});assert.equal(me.user.profileImage,profileImage);assert.equal(me.user.createdAt,'2025-07-01T12:00:00Z');}
});
test('explicit multi-origin LIVE config requires selected request origin, protects role distinction and fixed upstream',async()=>{
 const liveApp='https://afroeat-app.vercel.app', liveAdmin='https://afroeat-admin.vercel.app';
 const conf={AFROEAT_BFF_MODE:'LIVE',AFROEAT_BFF_SITE_ORIGINS:liveApp+','+liveAdmin};
 assert.throws(()=>getConfig(conf),/BFF_REQUEST_ORIGIN/);assert.throws(()=>getConfig(conf,'https://evil.invalid'),/BFF_REQUEST_ORIGIN/);
 assert.throws(()=>getConfig({...conf,AFROEAT_BFF_SITE_ORIGIN:liveApp},liveApp),/BFF_CONFIG/);
 for(const v of ['',null,liveApp+',',liveApp+','+liveApp,liveApp+','+liveAdmin+'/',liveApp+', https://evil.invalid',liveApp+',http://afroeat-admin.vercel.app',liveApp+',https://afroeat-admin.vercel.app:443',liveApp+',https://afroeat-admin.vercel.app.evil.invalid',liveApp+','+ADMIN])assert.throws(()=>getConfig({...conf,AFROEAT_BFF_SITE_ORIGINS:v},liveApp));
 assert.throws(()=>getConfig({AFROEAT_BFF_MODE:'TEST',AFROEAT_BFF_SITE_ORIGINS:APP+','+liveAdmin},APP));
 const app=getConfig(conf,liveApp),admin=getConfig(conf,liveAdmin);
 assert.equal(app.admin,false);assert.equal(admin.admin,true);assert.equal(app.base,admin.base);assert.equal(app.base,'https://afroeat-api-staging.vercel.app/api');
 assert.equal(getConfig({AFROEAT_BFF_MODE:'LIVE',AFROEAT_BFF_SITE_ORIGIN:liveAdmin}).admin,true);
 assert.throws(()=>getConfig({AFROEAT_BFF_MODE:'LIVE',AFROEAT_BFF_SITE_ORIGIN:liveAdmin},liveApp));
 const calls=[];const fetchUpstream=async(url,opts)=>{calls.push({url,origin:opts.headers.get('origin')});return json({items:[]});};
 const raw=(origin,route,headers={})=>new Request(origin+'/api/web-session?route='+encodeURIComponent(route),{headers:{'X-Afroeat-Web':'1',...headers}});
 const appGateway=createGateway({config:app,fetchUpstream});const adminGateway=createGateway({config:admin,fetchUpstream});
 assert.equal((await appGateway(raw(liveApp,'/admin/dashboard',{'X-Forwarded-Host':'afroeat-admin.vercel.app'}))).status,404);
 assert.equal((await appGateway(raw(liveApp,'/restaurants',{Origin:liveAdmin}))).status,403);
 assert.equal((await appGateway(raw(liveAdmin,'/restaurants'))).status,404);
 assert.equal((await appGateway(raw(liveApp,'/restaurants',{'X-Forwarded-Host':'afroeat-admin.vercel.app'}))).status,200);
 assert.equal(calls.at(-1).origin,liveApp);
 assert.equal((await adminGateway(raw(liveAdmin,'/admin/dashboard',{'X-Forwarded-Host':'afroeat-app.vercel.app'}))).status,401);
 assert.equal((await adminGateway(raw(liveAdmin,'/restaurants',{'X-Forwarded-Host':'afroeat-app.vercel.app'}))).status,200);
 assert.equal(calls.at(-1).origin,liveAdmin);assert.equal(calls.length,2);assert.ok(calls.every(c=>c.url.startsWith('https://afroeat-api-staging.vercel.app/api/')));
});
test('actual service adapter selects only request.url and rejects unsafe origins before upstream',async t=>{
 const envKeys=['AFROEAT_BFF_MODE','AFROEAT_BFF_SITE_ORIGIN','AFROEAT_BFF_SITE_ORIGINS'];const prior=envKeys.map(k=>[k,process.env[k]]);
 const app='https://afroeat-app.vercel.app',admin='https://afroeat-admin.vercel.app';
 try{
  process.env.AFROEAT_BFF_MODE='LIVE';delete process.env.AFROEAT_BFF_SITE_ORIGIN;process.env.AFROEAT_BFF_SITE_ORIGINS=app+','+admin;
  const call=t.mock.method(globalThis,'fetch',async(url,opt)=>{assert.ok(url.startsWith('https://afroeat-api-staging.vercel.app/api/'));return json({origin:opt.headers.get('origin')});});
  const mod=await import('../api/web-session.mjs');
  const req=(origin,headers={})=>new Request(origin+'/api/web-session?route=%2Frestaurants',{headers:{'X-Afroeat-Web':'1',...headers}});
  const a=await mod.default.fetch(req(app,{'X-Forwarded-Host':'afroeat-admin.vercel.app'}));assert.equal(a.status,200);assert.equal((await a.json()).origin,app);
  const b=await mod.default.fetch(req(admin,{'X-Forwarded-Host':'afroeat-app.vercel.app'}));assert.equal(b.status,200);assert.equal((await b.json()).origin,admin);
  const e=await mod.default.fetch(req('https://evil.invalid',{Origin:admin,'X-Forwarded-Host':'afroeat-admin.vercel.app'}));assert.equal(e.status,403);
  const spoof=await mod.default.fetch(req(app,{Origin:admin}));assert.equal(spoof.status,403);assert.equal(call.mock.callCount(),2);
  process.env.AFROEAT_BFF_SITE_ORIGIN=app;const conflict=await mod.default.fetch(req(app));assert.equal(conflict.status,503);assert.equal(call.mock.callCount(),2);
 }finally{t.mock.restoreAll();for(const [k,v] of prior){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});

test('same multi-origin project keeps client and admin logins isolated, admin MFA remains mandatory',async()=>{
 const client=fixture({origin:APP,multi:true}), admin=fixture({origin:ADMIN,multi:true});
 await assert.rejects(client.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture'}}),{code:'BFF_ROLE'});
 await assert.rejects(login(admin.transport),{code:'BFF_ROLE'});
 assert.equal(client.calls.length,0);assert.equal(admin.calls.length,0);
 const c=await login(client.transport);assert.equal(c.user.role,'client');
 await assert.rejects(client.transport.request('GET','/admin/dashboard',{token:c.token}),{code:'BFF_ROUTE'});
 const challenge=await admin.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture'}});
 assert.equal(challenge.requires2FA,true);assert.equal(admin.jar.has(SESSION),false);assert.equal(admin.jar.has(CHALLENGE),true);
 const a=await admin.transport.request('POST','/users/login/2fa',{body:{challengeToken:challenge.challengeToken,code:'123456'}});assert.equal(a.user.role,'admin');
 assert.equal((await admin.transport.request('GET','/users/me',{token:a.token})).user.role,'admin');
});
test('extra verification request crosses admin MFA/CSRF gate only, never public host',async()=>{
 const route='/admin/verification/requests';
 const body={userId:id,kind:'driving_licence',activityCountry:'CH',activityStatus:'employee',confirm:true};
 const pub=fixture();await login(pub.transport);const before=pub.calls.length;
 assert.equal((await pub.raw({method:'POST',route,body})).status,404);assert.equal(pub.calls.length,before);
 const f=fixture({origin:ADMIN});const challenge=await f.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture-pass'}});
 const pre=f.calls.length;
 assert.ok([401,403].includes((await f.raw({method:'POST',route,body})).status));assert.equal(f.calls.length,pre);
 const verified=await f.transport.request('POST','/users/login/2fa',{body:{challengeToken:challenge.challengeToken,code:'123456'}});
 const after=f.calls.length;
 assert.equal((await f.raw({method:'POST',route,body,headers:{'X-Afroeat-Session':'1'}})).status,403);assert.equal(f.calls.length,after);
 assert.equal((await f.transport.request('POST',route,{token:verified.token,body})).success,true);
 assert.equal(f.calls.at(-1).path,route);assert.equal(f.calls.at(-1).bearer,fakeAdmin);assert.deepEqual(f.calls.at(-1).body,body);
});
test('extra requests list and version-bound revoke are admin-only with MFA and CSRF',async()=>{
 const list='/admin/verification/requests/'+id, revoke='/admin/verification/requests/revoke';
 const body={userId:id,kind:'driving_licence',requestVersion:'11111111-1111-4111-8111-111111111111',confirm:true};
 const publicClient=fixture();await login(publicClient.transport);const initial=publicClient.calls.length;
 assert.equal((await publicClient.raw({route:list})).status,404);
 assert.equal((await publicClient.raw({method:'POST',route:revoke,body})).status,404);assert.equal(publicClient.calls.length,initial);
 const f=fixture({origin:ADMIN});const challenge=await f.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture-pass'}});
 assert.ok([401,403].includes((await f.raw({route:list})).status));
 const verified=await f.transport.request('POST','/users/login/2fa',{body:{challengeToken:challenge.challengeToken,code:'123456'}});
 const before=f.calls.length;
 assert.equal((await f.raw({method:'POST',route:revoke,body,headers:{'X-Afroeat-Session':'1'}})).status,403);assert.equal(f.calls.length,before);
 assert.equal((await f.transport.request('GET',list,{token:verified.token})).success,true);
 assert.equal(f.calls.at(-1).path,list);
 assert.equal((await f.transport.request('POST',revoke,{token:verified.token,body})).success,true);
 assert.equal(f.calls.at(-1).path,revoke);assert.equal(f.calls.at(-1).bearer,fakeAdmin);assert.deepEqual(f.calls.at(-1).body,body);
});

test('logout during an outstanding login must revoke the late-issued cookie before reload',async()=>{
 const f=fixture();
 let release;f.state.loginGate=new Promise(resolve=>{release=resolve;});
 const attempt=login(f.transport);const handled=attempt.catch(()=>null);
 while(!f.calls.some(call=>call.path==='/users/login')) await new Promise(resolve=>setImmediate(resolve));
 const closing=f.transport.logout();
 await new Promise(resolve=>setImmediate(resolve));
 release();
 await handled;assert.equal(await closing,true);
 assert.equal(f.jar.has(SESSION),false,'late login cookie resurrects session');
 assert.equal(await f.transport.hydrate(),null);
 assert.ok(f.revoked.has(fakeSession));
});

test('logout blocks new login and hydration while draining one outstanding login, duplicate logout shares result',async()=>{
 const f=fixture();let release;f.state.loginGate=new Promise(resolve=>{release=resolve;});
 const attempt=login(f.transport);
 while(!f.calls.some(call=>call.path==='/users/login')) await new Promise(resolve=>setImmediate(resolve));
 await assert.rejects(login(f.transport),{status:409});
 const first=f.transport.logout();const again=f.transport.logout();assert.equal(first,again);
 await assert.rejects(login(f.transport),{status:409});assert.equal(await f.transport.hydrate(),null);
 release();await attempt;assert.equal(await first,true);
 assert.equal(f.calls.filter(call=>call.path==='/users/login').length,1);
 assert.equal(f.calls.filter(call=>call.path==='/users/logout').length,1);
 assert.equal(f.jar.has(SESSION),false);
});
test('logout waits for late registration before revoking the issued session',async()=>{
 const f=fixture();let release;f.state.registerGate=new Promise(resolve=>{release=resolve;});
 const attempt=f.transport.request('POST','/users/register',{body:{role:'client',email:'fixture@example.invalid',password:'fixture-pass'}});
 while(!f.calls.some(call=>call.path==='/users/register')) await new Promise(resolve=>setImmediate(resolve));
 const closing=f.transport.logout();release();await attempt;assert.equal(await closing,true);
 assert.equal(await f.transport.hydrate(),null);assert.ok(f.revoked.has(fakeSession));
});
test('logout waits for a late MFA response before revoking the admin session',async()=>{
 const f=fixture({origin:ADMIN});
 const challenge=await f.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture-pass'}});
 let release;f.state.mfaGate=new Promise(resolve=>{release=resolve;});
 const attempt=f.transport.request('POST','/users/login/2fa',{body:{challengeToken:challenge.challengeToken,code:'123456'}});
 while(!f.calls.some(call=>call.path==='/users/login/2fa')) await new Promise(resolve=>setImmediate(resolve));
 const closing=f.transport.logout();release();await attempt;assert.equal(await closing,true);
 assert.ok(f.revoked.has(fakeAdmin));assert.equal(f.jar.has(CHALLENGE),false);assert.equal(await f.transport.hydrate(),null);
});

test('commercial activation route only on dedicated admin host, MFA session and CSRF; no generic route',async()=>{
 const path='/admin/restaurants/'+id+'/activate-commercial';
 const body={confirm:'ACTIVATE_COMMERCIAL',code:'654321'};
 const pub=fixture();
 assert.equal((await pub.raw({method:'POST',route:path,body})).status,404);assert.equal(pub.calls.length,0);
 const adm=fixture({origin:ADMIN});
 assert.equal((await adm.raw({method:'POST',route:path,body})).status,401);assert.equal(adm.calls.length,0);
 const challenge=await adm.transport.request('POST','/users/login',{body:{role:'admin',email:'fixture@example.invalid',password:'fixture-pass'}});
 assert.equal(challenge.requires2FA,true);
 assert.equal((await adm.raw({method:'POST',route:path,body})).status,401);
 const verified=await adm.transport.request('POST','/users/login/2fa',{body:{challengeToken:challenge.challengeToken,code:'123456'}});
 const before=adm.calls.length;
 assert.equal((await adm.raw({method:'POST',route:path,body,headers:{'X-Afroeat-Session':'1'}})).status,403);assert.equal(adm.calls.length,before);
 const result=await adm.transport.request('POST',path,{body,token:verified.token});
 assert.equal(result.success,true);assert.equal(adm.calls.at(-1).path,path);assert.equal(adm.calls.at(-1).bearer,fakeAdmin);assert.deepEqual(adm.calls.at(-1).body,body);
 adm.state.activationError='ACTIVATION_HISTORY_REVIEW_REQUIRED';
 await assert.rejects(adm.transport.request('POST',path,{body,token:verified.token}), e=>e.status===409&&e.code==='ACTIVATION_HISTORY_REVIEW_REQUIRED'&&!String(e.message).includes(fakeAdmin));
 assert.equal((await adm.raw({method:'POST',route:'/admin/restaurants/'+id+'/arbitrary',body})).status,404);
});
