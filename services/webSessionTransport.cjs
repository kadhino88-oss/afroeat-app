'use strict';
// Browser-only transport. A capability is a random local identifier for one
// verified UI identity, never a JWT, cookie, bearer or server credential.
const {shouldLogoutOnUnauthorized}=require('./apiAuthPolicy');
const {createAbortScope,makeAbortError,throwIfCancelled}=require('./requestAbortScope.cjs');
const {requireServerRole,invalidServerRole}=require('./serverRolePolicy.cjs');
const GATEWAY='/api/web-session';
const CHALLENGE='web-mfa-pending'; // UI-state marker only; actual challenge is HttpOnly.
const invalid=()=>Object.assign(new Error('Réponse de session invalide.'),{code:'API_INVALID_RESPONSE'});
function createTransport({fetcher=globalThis.fetch,randomUUID=()=>globalThis.crypto.randomUUID()}={}) {
  let csrf=null, capability=null, unauthorized=null, generation=0, boot=null, authFlight=null, logoutFlight=null;
  const reset = () => { generation++; csrf=null; capability=null; boot=null; };
  const token = () => capability;
  const setUnauthorizedHandler=handler=>{unauthorized=typeof handler==='function'?handler:null;};
  const endpointUrl=endpoint=>{
    if(typeof endpoint!=='string'||!endpoint.startsWith('/')||endpoint.startsWith('//')||endpoint.includes('#')||endpoint.includes('\\')) throw new Error('Endpoint web non autorisé.');
    const [path,...query]=endpoint.split('?');
    if(!/^\/[A-Za-z0-9/_-]+$/.test(path)||path.includes('//')||query.length>1) throw new Error('Endpoint web non autorisé.');
    const params=new URLSearchParams(query[0]||'');
    if(params.has('route')) throw new Error('Endpoint web non autorisé.');
    params.set('route',path);
    return {url:GATEWAY+'?'+params.toString(),path};
  };
  const call=async(method,endpoint,{body,token:requestedToken,headers={},timeout=15000,bootstrapping=false,signal:externalSignal}={})=>{
    const {url,path}=endpointUrl(endpoint);
    const startedGeneration=generation;
    const auth=Boolean(requestedToken);
    if(auth&&requestedToken!==capability) throw Object.assign(new Error('Session web obsolète.'),{status:401});
    const readOnly=method==='GET';
    if((!readOnly||auth)&&!csrf&&!bootstrapping) throw Object.assign(new Error('Session web non initialisée.'),{status:403});
    const safeHeaders={'Accept':'application/json','X-Afroeat-Web':'1'};
    if(auth) safeHeaders['X-Afroeat-Session']='1';
    if(csrf) safeHeaders['X-Afroeat-CSRF']=csrf;
    for(const [key,value] of Object.entries(headers||{})) {
      if(key.toLowerCase()==='idempotency-key') safeHeaders['Idempotency-Key']=value;
      else if(key.toLowerCase()!=='content-type') throw new Error('En-tête web non autorisé.');
    }
    if(body!==undefined) safeHeaders['Content-Type']='application/json';
    throwIfCancelled(externalSignal);
    const scope=createAbortScope(timeout,externalSignal);
    try {
    let res;
    try {
      res=await fetcher(url,{method,headers:safeHeaders,credentials:'same-origin',cache:'no-store',
        redirect:'error',signal:scope.signal,body:body===undefined?undefined:JSON.stringify(body)});
    } catch { if(externalSignal?.aborted)throw makeAbortError();throw new Error('Impossible de contacter le serveur. Vérifie ta connexion.'); }
    let data={};
    if(res.status!==204) {
      if(!/application\/json/i.test(res.headers.get('content-type')||'')) throw invalid();
      try{data=await res.json();}catch{if(externalSignal?.aborted)throw makeAbortError();throw invalid();}
      if(!data||typeof data!=='object') throw invalid();
    }
    throwIfCancelled(externalSignal);
    if(startedGeneration!==generation) throw Object.assign(new Error('Session web modifiée.'),{status:401});
    const nextCsrf=res.headers.get('x-afroeat-csrf');
    if(nextCsrf) {
      if(!/^[a-f0-9]{64}$/.test(nextCsrf)) throw invalid();
      csrf=nextCsrf;
    }
    if(!res.ok) {
      // A malformed server identity differs from an ordinary guest/expired session.
      if(data.code==='BFF_PROFILE'||data.code==='BFF_AUTH_RESPONSE'){reset();throw invalidServerRole();}
      const error=Object.assign(new Error(typeof data.message==='string'?data.message:'Requête refusée.'),{status:res.status,data,code:data.code});
      if(auth && (data.code==='BFF_CSRF'||shouldLogoutOnUnauthorized({status:res.status,token:requestedToken,endpoint:path}))) {
        const stale=capability; reset(); if(unauthorized) unauthorized(stale);
      }
      throw error;
    }
    if(data.sessionAuthenticated===true && ['/users/login','/users/register','/users/login/2fa'].includes(path)) {
      if(!nextCsrf||!data.user?._id) throw invalid();
      try { requireServerRole(data.user); } catch(error) { reset(); throw error; }
      capability='web-ui:'+randomUUID();
      // Existing screens consume the local-only "token" compatibility field.
      // It is never sent, persisted, or used to authenticate with the server.
      return {...data,token:capability};
    }
    if(data.requires2FA===true && path==='/users/login') {
      if(!nextCsrf) throw invalid();
      capability=null;
      return {...data,challengeToken:CHALLENGE};
    }
    if(path==='/users/me'&&auth){
      try { requireServerRole(data.user); } catch(error) { reset(); throw error; }
    }
    if(Array.isArray(data)) return data;
    return {...data,success:typeof data.success==='boolean'?data.success:true,status:res.status};
    } finally { scope.clear(); }
  };
  const bootstrap=async()=>{
    if(csrf) return;
    if(!boot) boot=(async()=>{
      const result=await call('GET','/session/csrf',{bootstrapping:true});
      if(!/^[a-f0-9]{64}$/.test(result.csrf||'')) throw invalid();
      csrf=result.csrf;
    })().finally(()=>{boot=null;});
    await boot;
  };
  const hydrate=async()=>{
    if(logoutFlight) return null;
    reset();
    const started=generation;
    await bootstrap();
    if(started!==generation) return null;
    // The local capability is provisional until /users/me authenticates HttpOnly
    // cookie. It never enters React state before this succeeds.
    capability='web-ui:'+randomUUID();
    try {
      const profile=await call('GET','/users/me',{token:capability});
      if(profile.sessionAuthenticated!==true||!profile.user?._id) throw invalid();
      return {user:profile.user,token:capability};
    } catch(error) { if(started===generation) reset(); if(error.status===401) return null; throw error; }
  };
  const performRequest=async(method,endpoint,opts={})=>{
    if(method!=='GET'&&!opts.token&&endpoint!=='/users/login/2fa') await bootstrap();
    if(endpoint==='/users/login/2fa') {
      if(opts.body?.challengeToken!==CHALLENGE) throw new Error('Défi web expiré.');
      opts={...opts,body:{code:opts.body.code}};
    }
    return call(method,endpoint,opts);
  };
  const request=(method,endpoint,opts={})=>{
    if(logoutFlight) return Promise.reject(Object.assign(new Error('Déconnexion en cours.'),{status:409}));
    const authenticating=method==='POST'&&['/users/login','/users/register','/users/login/2fa'].includes(endpoint);
    if(!authenticating) return performRequest(method,endpoint,opts);
    if(authFlight) return Promise.reject(Object.assign(new Error('Connexion en cours.'),{status:409}));
    const pending=performRequest(method,endpoint,opts).finally(()=>{if(authFlight===pending) authFlight=null;});
    authFlight=pending;
    return pending;
  };
  const logout=()=>{
    if(logoutFlight) return logoutFlight;
    const pending=(async()=>{
      // A login/register/MFA response may still set an HttpOnly session cookie.
      // Wait for that bounded operation before revoking the resulting session.
      // The React caller has already invalidated its visible identity/epoch.
      if(authFlight) await authFlight.catch(()=>{});
      const before=csrf;
      reset();
      if(!before) return false;
      csrf=before;
      try { const result=await call('POST','/users/logout',{body:{}}); return result.status===204; }
      catch { return false; }
      finally { reset(); }
    })().finally(()=>{if(logoutFlight===pending) logoutFlight=null;});
    logoutFlight=pending;
    return pending;
  };
  return {request,hydrate,logout,reset,token,setUnauthorizedHandler};
}
module.exports={createTransport,CHALLENGE};
